import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { STORAGE_KEYS, TUNING_SAVE_DEBOUNCE_MS } from '../core/constants';
import { bool, choice, defineSection, int, num } from './params';
import { COMMON_SECTIONS, registerCommonSections } from './sections';
import type { StorageLike } from './storage';
import { TuningStore } from './TuningStore';

const ground = defineSection({
  id: 'ground', label: 'Ground', scope: 'fighter', order: 1, collapsed: false,
  params: {
    runSpeed: num('Run speed', 8, 2, 30, 0.1, 'm/s'),
    jumps: int('Jumps', 1, 0, 3),
    snap: bool('Snap', true),
    mode: choice('Mode', 'a', ['a', 'b']),
  },
});
const air = defineSection({
  id: 'air', label: 'Air', scope: 'fighter', order: 2, collapsed: false,
  params: { gravity: num('Gravity', 32, 5, 100, 1), maxFallSpeed: num('Fall', 55, 10, 120, 1) },
});
const KEY = 'spidass.ground';

function fakeStorage(initial?: unknown) {
  const data = new Map<string, string>();
  if (initial !== undefined) data.set(STORAGE_KEYS.tuning, JSON.stringify(initial));
  const storage: StorageLike = {
    getItem: (k) => data.get(k) ?? null,
    setItem: (k, v) => void data.set(k, v),
  };
  const saved = () => JSON.parse(data.get(STORAGE_KEYS.tuning) ?? 'null');
  return { storage, saved };
}

function setup(initial?: unknown) {
  const { storage, saved } = fakeStorage(initial);
  const store = new TuningStore({ storage });
  const live = store.register(ground, { owner: 'spidass', defaults: { runSpeed: 9 } });
  return { store, live, storage, saved };
}

beforeEach(() => {
  vi.useFakeTimers();
  vi.spyOn(console, 'warn').mockImplementation(() => {});
});
afterEach(() => {
  vi.useRealTimers();
  vi.restoreAllMocks();
});

describe('TuningStore validation', () => {
  it('writes into the live object and clamps to range', () => {
    const { store, live } = setup();
    store.set(KEY, 'runSpeed', 999);
    expect(live.runSpeed).toBe(30);
    store.set(KEY, 'runSpeed', -5);
    expect(live.runSpeed).toBe(2);
  });

  it('rounds ints', () => {
    const { store, live } = setup();
    store.set(KEY, 'jumps', 2.6);
    expect(live.jumps).toBe(3);
  });

  it('rejects NaN, non-finite and wrong types, keeping the old value', () => {
    const { store, live } = setup();
    for (const bad of [NaN, Infinity, '12', null, undefined]) {
      expect(store.set(KEY, 'runSpeed', bad)).toBe(false);
    }
    expect(store.set(KEY, 'snap', 1)).toBe(false);
    expect(store.set(KEY, 'mode', 'c')).toBe(false);
    expect(store.set(KEY, 'nope', 1)).toBe(false);
    expect(live).toMatchObject({ runSpeed: 9, snap: true, mode: 'a' });
  });
});

describe('TuningStore defaults and reset', () => {
  it('overlays fighter overrides on schema defaults', () => {
    const { store, live } = setup();
    expect(live.runSpeed).toBe(9);
    expect(store.effectiveDefault(KEY, 'runSpeed')).toBe(9);
    expect(store.isOverridden(KEY, 'runSpeed')).toBe(false);
  });

  it('reset restores the effective default and removes the override', () => {
    const { store, live, saved } = setup();
    store.set(KEY, 'runSpeed', 12);
    expect(store.isOverridden(KEY, 'runSpeed')).toBe(true);
    store.reset(KEY, 'runSpeed');
    expect(live.runSpeed).toBe(9);
    expect(store.isOverridden(KEY, 'runSpeed')).toBe(false);
    store.flush();
    expect(saved()).toEqual({});
  });

  it('resetSection restores every param', () => {
    const { store, live } = setup();
    store.set(KEY, 'runSpeed', 12);
    store.set(KEY, 'snap', false);
    store.resetSection(KEY);
    expect(live).toMatchObject({ runSpeed: 9, snap: true });
  });

  it('resetAll clears one owner, or everything', () => {
    const { store, live, saved } = setup({ 'other.ground': { runSpeed: 4 } });
    const common = registerCommonSections(store, { debugUrl: false });
    store.set(KEY, 'runSpeed', 12);
    store.set('camera', 'distance', 8);
    store.resetAll({ owner: 'spidass' });
    expect(live.runSpeed).toBe(9);
    expect(common.camera.distance).toBe(8);
    store.flush();
    expect(saved()).toEqual({ camera: { distance: 8 }, 'other.ground': { runSpeed: 4 } });
    store.resetAll();
    expect(common.camera.distance).toBe(5.5);
    store.flush();
    expect(saved()).toEqual({});
  });
});

describe('TuningStore persistence', () => {
  it('starts the Colosseum empty with the mixed horde on F8, and respects saved choices', () => {
    const arena = { debugUrl: false, colosseum: true };
    expect(registerCommonSections(new TuningStore(), arena).combat).toMatchObject({
      enemies: false, arenaEnemies: 'Horde', hordeSize: '1250',
    });
    expect(registerCommonSections(new TuningStore(), { debugUrl: false }).combat.enemies).toBe(false);
    const saved = { enemies: true, arenaEnemies: 'Crawlers', hordeSize: '100' };
    const { storage } = fakeStorage({ combat: saved });
    expect(registerCommonSections(new TuningStore({ storage }), arena).combat).toMatchObject(saved);
  });

  it('unregisters fighter sections and restores their overrides when registered again', () => {
    const { store } = setup();
    store.register(air, { owner: 'spidass' });
    store.register(ground, { owner: 'jchrist' });
    store.set(KEY, 'runSpeed', 12);

    store.unregisterOwner('spidass');

    expect(store.sections({ owner: 'spidass' })).toEqual([]);
    expect(store.sections({ owner: 'jchrist' })).toHaveLength(1);
    expect(store.register(ground, { owner: 'spidass' }).runSpeed).toBe(12);
  });

  it('stores only overrides, debounced', () => {
    const { store, saved } = setup();
    store.set(KEY, 'runSpeed', 12);
    store.set(KEY, 'runSpeed', 13);
    expect(saved()).toBeNull();
    vi.advanceTimersByTime(TUNING_SAVE_DEBOUNCE_MS);
    expect(saved()).toEqual({ [KEY]: { runSpeed: 13 } });
  });

  it('round-trips through storage', () => {
    const first = setup();
    first.store.set(KEY, 'runSpeed', 12.5);
    first.store.set(KEY, 'mode', 'b');
    first.store.flush();

    const second = new TuningStore({ storage: first.storage });
    const live = second.register(ground, { owner: 'spidass', defaults: { runSpeed: 9 } });
    expect(live).toMatchObject({ runSpeed: 12.5, mode: 'b' });
    expect(second.isOverridden(KEY, 'runSpeed')).toBe(true);
  });

  it('clamps stored values, ignores unknown keys and keeps other sections', () => {
    const { store, live, saved } = setup({
      [KEY]: { runSpeed: 500, gone: 3, snap: 'yes' },
      'other.ground': { runSpeed: 4 },
    });
    expect(live.runSpeed).toBe(30);
    expect(live.snap).toBe(true);
    expect(live).not.toHaveProperty('gone');
    store.set(KEY, 'jumps', 2);
    store.flush();
    expect(saved()).toEqual({ [KEY]: { runSpeed: 30, jumps: 2 }, 'other.ground': { runSpeed: 4 } });
  });

  it('survives corrupt stored data', () => {
    const storage: StorageLike = { getItem: () => '{oops', setItem: () => {} };
    const live = new TuningStore({ storage }).register(ground, { owner: 'spidass' });
    expect(live.runSpeed).toBe(8);
  });
});

describe('TuningStore change notification', () => {
  it('notifies only on real changes, until unsubscribed', () => {
    const { store } = setup();
    const listener = vi.fn();
    const off = store.onChange(listener);
    store.set(KEY, 'runSpeed', 12);
    store.set(KEY, 'runSpeed', 12);
    expect(listener).toHaveBeenCalledTimes(1);
    expect(listener).toHaveBeenCalledWith(KEY, 'runSpeed', 12);
    off();
    store.set(KEY, 'runSpeed', 13);
    expect(listener).toHaveBeenCalledTimes(1);
  });
});

describe('TuningStore export and import', () => {
  it('round-trips overrides', () => {
    const source = setup().store;
    source.set(KEY, 'runSpeed', 10.5);
    const json = source.exportOverrides();
    expect(JSON.parse(json)).toEqual({
      version: 1, fighter: 'spidass', overrides: { [KEY]: { runSpeed: 10.5 } },
    });
    const { store, live } = setup();
    expect(store.importOverrides(json)).toEqual({ applied: 1, rejected: [] });
    expect(live.runSpeed).toBe(10.5);
  });

  it('reports what it rejects', () => {
    const { store } = setup();
    const result = store.importOverrides(JSON.stringify({
      version: 1,
      overrides: { [KEY]: { runSpeed: 'fast', nope: 1, jumps: 2 }, 'x.ground': { a: 1 } },
    }));
    expect(result).toEqual({ applied: 1, rejected: [`${KEY}.runSpeed`, `${KEY}.nope`, 'x.ground.a'] });
    expect(store.importOverrides('nonsense').applied).toBe(0);
    expect(store.importOverrides('{"version":2,"overrides":{}}').rejected).toHaveLength(1);
  });
});

describe('presets', () => {
  it('scales effective defaults after resetting the fighter sections', () => {
    const { store, live } = setup();
    const airLive = store.register(air, { owner: 'spidass' });
    store.set(KEY, 'jumps', 3);
    store.applyPreset('fast', 'spidass');
    expect(live.runSpeed).toBe(11.7); // 9 × 1.3
    expect(live.jumps).toBe(1); // reset
    store.applyPreset('lowGravity', 'spidass');
    expect(live.runSpeed).toBe(9);
    expect(airLive.gravity).toBe(16);
    expect(airLive.maxFallSpeed).toBe(33);
    store.applyPreset('default', 'spidass');
    expect(airLive.gravity).toBe(32);
  });

  it('leaves common sections alone', () => {
    const { store } = setup();
    const common = registerCommonSections(store, { debugUrl: false });
    store.set('camera', 'distance', 8);
    store.applyPreset('default', 'spidass');
    expect(common.camera.distance).toBe(8);
  });
});

describe('schema invariants', () => {
  it('uses unique section ids', () => {
    expect(new Set(COMMON_SECTIONS.map((s) => s.id)).size).toBe(COMMON_SECTIONS.length);
  });

  const params = COMMON_SECTIONS.flatMap((s) =>
    Object.entries(s.params).map(([name, p]) => [`${s.id}.${name}`, p] as const),
  );
  it.each(params)('%s is well formed', (_name, p) => {
    expect(p.label.length).toBeGreaterThan(0);
    if (p.kind === 'num' || p.kind === 'int') {
      expect(p.step).toBeGreaterThan(0);
      expect(p.def).toBeGreaterThanOrEqual(p.min);
      expect(p.def).toBeLessThanOrEqual(p.max);
    }
    if (p.kind === 'choice') expect(p.options).toContain(p.def);
  });
});
