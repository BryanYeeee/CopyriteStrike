// The F1 panel (docs/tuning-and-debug.md §5). The DOM changes only when the store does.
import { PRESETS } from '../../config/presets';
import { isRecord, readJson, writeJson, type StorageLike } from '../../config/storage';
import type { RegisteredSection, TuningStore } from '../../config/TuningStore';
import { STORAGE_KEYS } from '../../core/constants';
import { JsonDialog } from './JsonDialog';
import { createRow, el, type Row } from './rows';
import './panel.css';

export interface SectionAction {
  label(): string;
  run(): void;
}

export interface TuningPanelOptions {
  fighter: string;
  /** The registry, for the Fighter picker. Choosing one saves and switches to it. */
  fighters?: { id: string; name: string }[];
  onPickFighter?(id: string): void;
  storage: StorageLike | null;
  forceOpen: boolean;
  /** Extra buttons, by section key. */
  actions: Record<string, SectionAction[]>;
  onVisibilityChange(visible: boolean): void;
}

interface PanelState {
  visible: boolean;
  open: Record<string, boolean>;
}

export class TuningPanel {
  private readonly root = el('aside', 'tuning-panel');
  private readonly rows = new Map<string, Row>();
  private readonly counters = new Map<string, () => void>();
  private readonly dialog: JsonDialog;
  private readonly state: PanelState;
  private readonly unsubscribe: () => void;

  constructor(
    parent: HTMLElement,
    private readonly store: TuningStore,
    private readonly options: TuningPanelOptions,
  ) {
    const saved = readJson(options.storage, STORAGE_KEYS.panel);
    this.state = {
      visible: options.forceOpen || (isRecord(saved) && saved.visible === true),
      open: isRecord(saved) && isRecord(saved.open) ? (saved.open as Record<string, boolean>) : {},
    };
    this.dialog = new JsonDialog(store);
    this.root.append(this.header(), ...this.body(), this.dialog.element);
    parent.append(this.root);

    // A focused button or checkbox would react to Space and Enter.
    this.root.addEventListener('click', (event) => {
      const target = event.target as HTMLElement;
      if (event.detail > 0 && target.matches('button, input[type=checkbox]')) target.blur();
    });
    this.unsubscribe = store.onChange((key, param) => {
      this.rows.get(`${key}.${param}`)?.refresh();
      this.counters.get(key)?.();
    });
    this.setVisible(this.state.visible);
  }

  dispose(): void {
    this.unsubscribe();
    this.root.remove();
  }

  toggle(): void {
    this.setVisible(!this.state.visible);
  }

  private setVisible(visible: boolean): void {
    this.state.visible = visible;
    this.root.hidden = !visible;
    if (!visible) (document.activeElement as HTMLElement | null)?.blur();
    this.save();
    this.options.onVisibilityChange(visible);
  }

  private save(): void {
    writeJson(this.options.storage, STORAGE_KEYS.panel, this.state);
  }

  private header(): HTMLElement {
    const { fighter } = this.options;
    const header = el('header');
    header.append(el('h2', '', `Tuning · ${fighter}`));

    const pick = this.options.onPickFighter;
    const picker = el('select');
    picker.setAttribute('aria-label', 'Fighter');
    for (const f of this.options.fighters ?? []) picker.add(new Option(f.name, f.id));
    picker.value = fighter;
    picker.addEventListener('change', () => {
      if (picker.value !== fighter) pick?.(picker.value);
    });

    const presets = el('select');
    presets.setAttribute('aria-label', 'Preset');
    presets.add(new Option('Preset…', ''));
    for (const preset of PRESETS) presets.add(new Option(preset.label, preset.id));
    presets.disabled = this.store.sections({ owner: fighter }).length === 0;
    if (presets.disabled) presets.title = 'No fighter params registered yet';
    presets.addEventListener('change', () => {
      this.store.applyPreset(presets.value, fighter);
      presets.value = '';
      presets.blur();
    });

    const copy = this.button('Copy JSON', async () => {
      const json = this.store.exportOverrides(fighter);
      try {
        await navigator.clipboard.writeText(json);
        copy.textContent = 'Copied';
        setTimeout(() => (copy.textContent = 'Copy JSON'), 1200);
      } catch {
        this.dialog.openCopy(json);
      }
    });

    const buttons = el('div', 'tp-buttons');
    buttons.append(
      ...(this.options.fighters?.length ? [picker] : []),
      presets,
      this.button('Reset all', () => this.store.resetAll()),
      copy,
      this.button('Import JSON', () => this.dialog.openImport()),
      this.button('Hide', () => this.setVisible(false)),
    );
    header.append(buttons);
    return header;
  }

  private body(): HTMLElement[] {
    const sections = this.store.sections();
    const fighter = sections.filter((s) => s.owner === this.options.fighter);
    const common = sections.filter((s) => s.owner === null);
    const nodes = [el('h3', 'tp-group', `Fighter: ${this.options.fighter}`)] as HTMLElement[];
    if (fighter.length === 0) nodes.push(el('p', 'tp-empty', 'No fighter params yet.'));
    nodes.push(...fighter.map((s) => this.section(s)));
    nodes.push(el('h3', 'tp-group', 'Common'), ...common.map((s) => this.section(s)));
    return nodes;
  }

  private section(section: RegisteredSection): HTMLElement {
    const { key, def } = section;
    const details = el('details');
    details.dataset.section = key;
    details.open = this.state.open[key] ?? !def.collapsed;
    details.addEventListener('toggle', () => {
      this.state.open[key] = details.open;
      this.save();
    });

    const summary = el('summary');
    const count = el('span', 'tp-count');
    const reset = this.button('↺', () => this.store.resetSection(key));
    reset.title = `Reset ${def.label}`;
    reset.addEventListener('click', (event) => event.preventDefault()); // don't toggle
    summary.append(el('span', 'tp-title', def.label), count, reset);
    details.append(summary);

    const actions = this.options.actions[key];
    if (actions) {
      const bar = el('div', 'tp-buttons');
      for (const action of actions) {
        const button = this.button(action.label(), () => {
          action.run();
          button.textContent = action.label();
        });
        bar.append(button);
      }
      details.append(bar);
    }

    const names = Object.keys(def.params);
    for (const name of names) {
      const row = createRow(this.store, section, name, def.params[name]!);
      this.rows.set(`${key}.${name}`, row);
      details.append(row.element);
    }

    const updateCount = () => {
      const modified = names.filter((name) => this.store.isOverridden(key, name)).length;
      count.textContent = modified ? `${modified} modified` : '';
      reset.disabled = modified === 0;
    };
    updateCount();
    this.counters.set(key, updateCount);
    return details;
  }

  private button(label: string, run: () => void): HTMLButtonElement {
    const button = el('button', '', label);
    button.type = 'button';
    button.addEventListener('click', run);
    return button;
  }
}
