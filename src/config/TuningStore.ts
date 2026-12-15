import { STORAGE_KEYS, TUNING_SAVE_DEBOUNCE_MS } from '../core/constants';
import type { EventBus } from '../core/EventBus';
import type { GameEvents } from '../core/events';
import { coerce, type SectionDef, type SectionValues, type TuningValue } from './params';
import { PRESETS } from './presets';
import { isRecord, readJson, writeJson, type StorageLike } from './storage';

export interface RegisteredSection {
  /** `<owner>.<id>` for fighter sections, `<id>` for common ones. */
  key: string;
  owner: string | null;
  def: SectionDef;
  /** The live object handed out by `register`. Written in place. */
  values: Record<string, TuningValue>;
  /** Effective defaults: schema defaults overlaid with fighter overrides. */
  defaults: Readonly<Record<string, TuningValue>>;
}

export interface TuningStoreOptions {
  storage?: StorageLike | null;
  events?: EventBus<GameEvents>;
}

type Overrides = Record<string, Record<string, unknown>>;
type ChangeListener = (key: string, param: string, value: TuningValue) => void;

/** Owns every tunable: live values, validation, defaults and persisted overrides. */
export class TuningStore {
  private readonly registry = new Map<string, RegisteredSection>();
  private readonly listeners = new Set<ChangeListener>();
  private readonly storage: StorageLike | null;
  private readonly events?: EventBus<GameEvents>;
  /** What gets persisted. Also holds sections that aren't registered this session. */
  private readonly overrides: Overrides = {};
  private saveTimer: ReturnType<typeof setTimeout> | null = null;

  constructor(options: TuningStoreOptions = {}) {
    this.storage = options.storage ?? null;
    this.events = options.events;
    const stored = readJson(this.storage, STORAGE_KEYS.tuning);
    if (isRecord(stored)) {
      for (const [key, params] of Object.entries(stored)) {
        if (isRecord(params)) this.overrides[key] = { ...params };
      }
    }
  }

  register<S extends SectionDef>(
    section: S,
    options: { owner?: string; defaults?: Partial<SectionValues<S>> } = {},
  ): SectionValues<S> {
    const owner = section.scope === 'fighter' ? (options.owner ?? null) : null;
    if (section.scope === 'fighter' && !owner) throw new Error(`Section ${section.id} needs an owner`);
    const key = owner ? `${owner}.${section.id}` : section.id;
    if (this.registry.has(key)) throw new Error(`Section ${key} is already registered`);

    const defaults: Record<string, TuningValue> = {};
    const defaultOverrides = (options.defaults ?? {}) as Record<string, unknown>;
    for (const [name, param] of Object.entries(section.params)) {
      defaults[name] = param.def;
      if (name in defaultOverrides) {
        const value = coerce(param, defaultOverrides[name]);
        if (value === undefined) console.warn(`Invalid default override ${key}.${name}`);
        else defaults[name] = value;
      }
    }
    for (const name of Object.keys(defaultOverrides)) {
      if (!(name in section.params)) console.warn(`Unknown default override ${key}.${name}`);
    }

    const values = { ...defaults };
    this.registry.set(key, { key, owner, def: section, values, defaults });
    this.applyStored(key);
    return values as SectionValues<S>;
  }

  /** Removes one fighter's live sections while retaining its persisted overrides. */
  unregisterOwner(owner: string): void {
    for (const [key, section] of this.registry) {
      if (section.owner === owner) this.registry.delete(key);
    }
  }

  /** Returns false when the key or value is rejected. */
  set(key: string, param: string, raw: unknown): boolean {
    const section = this.registry.get(key);
    const def = section?.def.params[param];
    if (!section || !def) return false;
    const value = coerce(def, raw);
    if (value === undefined) return false;
    this.write(section, param, value);
    return true;
  }

  reset(key: string, param: string): void {
    const section = this.registry.get(key);
    const fallback = section?.defaults[param];
    if (section && fallback !== undefined) this.write(section, param, fallback);
  }

  resetSection(key: string): void {
    const section = this.registry.get(key);
    if (!section) return;
    for (const param of Object.keys(section.defaults)) this.reset(key, param);
  }

  /** Clears every override, or just one fighter's. Includes sections not registered now. */
  resetAll(options: { owner?: string } = {}): void {
    const { owner } = options;
    for (const key of Object.keys(this.overrides)) {
      if (!this.registry.has(key) && (!owner || key.startsWith(`${owner}.`))) {
        delete this.overrides[key];
      }
    }
    for (const section of this.sections(options)) this.resetSection(section.key);
    this.scheduleSave();
  }

  isOverridden(key: string, param: string): boolean {
    const section = this.registry.get(key);
    return !!section && section.values[param] !== section.defaults[param];
  }

  effectiveDefault(key: string, param: string): TuningValue | undefined {
    return this.registry.get(key)?.defaults[param];
  }

  onChange(listener: ChangeListener): () => void {
    this.listeners.add(listener);
    return () => void this.listeners.delete(listener);
  }

  /** Registered sections in panel order, optionally for one fighter only. */
  sections(options: { owner?: string } = {}): RegisteredSection[] {
    return [...this.registry.values()]
      .filter((s) => !options.owner || s.owner === options.owner)
      .sort((a, b) => a.def.order - b.def.order);
  }

  exportOverrides(fighter?: string): string {
    const overrides: Overrides = {};
    for (const { key } of this.sections()) {
      if (this.overrides[key]) overrides[key] = this.overrides[key];
    }
    const active = fighter ?? this.sections().find((s) => s.owner)?.owner ?? null;
    return JSON.stringify({ version: 1, fighter: active, overrides }, null, 2);
  }

  /** Applies exported JSON on top of the current values. */
  importOverrides(json: string): { applied: number; rejected: string[] } {
    let data: unknown;
    try {
      data = JSON.parse(json);
    } catch {
      return { applied: 0, rejected: ['not valid JSON'] };
    }
    if (!isRecord(data) || data.version !== 1 || !isRecord(data.overrides)) {
      return { applied: 0, rejected: ['expected { "version": 1, "overrides": { … } }'] };
    }

    let applied = 0;
    const rejected: string[] = [];
    for (const [key, params] of Object.entries(data.overrides)) {
      if (!isRecord(params)) {
        rejected.push(key);
        continue;
      }
      for (const [param, value] of Object.entries(params)) {
        if (this.set(key, param, value)) applied++;
        else rejected.push(`${key}.${param}`);
      }
    }
    return { applied, rejected };
  }

  /** Sets every param of the fighter to default × preset multiplier. */
  applyPreset(presetId: string, owner: string): void {
    const preset = PRESETS.find((p) => p.id === presetId);
    if (!preset) return;
    for (const section of this.sections({ owner })) {
      const multipliers = preset.multipliers[section.def.id] ?? {};
      for (const [param, fallback] of Object.entries(section.defaults)) {
        const factor = multipliers[param];
        const scaled = factor !== undefined && typeof fallback === 'number';
        this.set(section.key, param, scaled ? fallback * factor : fallback);
      }
    }
  }

  /** Writes any pending save now (call before the page goes away). */
  flush(): void {
    if (this.saveTimer === null) return;
    clearTimeout(this.saveTimer);
    this.saveTimer = null;
    writeJson(this.storage, STORAGE_KEYS.tuning, this.overrides);
  }

  private applyStored(key: string): void {
    const stored = this.overrides[key];
    const section = this.registry.get(key);
    if (!stored || !section) return;
    delete this.overrides[key];
    for (const [param, raw] of Object.entries(stored)) {
      const def = section.def.params[param];
      const value = def ? coerce(def, raw) : undefined;
      if (value === undefined) {
        console.warn(`Dropping stored value ${key}.${param}`);
        continue;
      }
      section.values[param] = value;
      this.record(section, param, value);
    }
  }

  private write(section: RegisteredSection, param: string, value: TuningValue): void {
    if (section.values[param] === value) return;
    section.values[param] = value;
    this.record(section, param, value);
    this.scheduleSave();
    for (const listener of this.listeners) listener(section.key, param, value);
    this.events?.emit('tuning:changed', { section: section.key, key: param, value });
  }

  /** Keeps `overrides` holding only values that differ from the effective default. */
  private record(section: RegisteredSection, param: string, value: TuningValue): void {
    const entry = this.overrides[section.key] ?? {};
    if (value === section.defaults[param]) delete entry[param];
    else entry[param] = value;
    if (Object.keys(entry).length > 0) this.overrides[section.key] = entry;
    else delete this.overrides[section.key];
  }

  private scheduleSave(): void {
    if (this.saveTimer !== null) clearTimeout(this.saveTimer);
    this.saveTimer = setTimeout(() => this.flush(), TUNING_SAVE_DEBOUNCE_MS);
  }
}
