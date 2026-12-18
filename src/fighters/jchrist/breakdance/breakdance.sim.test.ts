import RAPIER from '@dimforge/rapier3d-compat';
import { beforeAll, describe, expect, it } from 'vitest';
import { TrainingDummy } from '../../../combat/dummy/TrainingDummy';
import { SIM_DT } from '../../../core/constants';
import { createSim } from '../../../movement/testHarness';
import { BOOK_ID, type BookAbility } from '../book/BookAbility';
import { jchrist } from '../definition';
import { BREAKDANCE_STATE } from './BreakdanceState';
import { elevationJitter, pageNoise, yawJitter } from './pageJitter';
import type { BreakdanceTuning } from './tuning';

beforeAll(async () => {
  await RAPIER.init();
});

function setup(dummyAt?: number) {
  const sim = createSim({ def: jchrist });
  const t = sim.store.sections({ owner: 'jchrist' }).find((s) => s.key === 'jchrist.breakdance')!
    .values as unknown as BreakdanceTuning;
  let dummy: TrainingDummy | null = null;
  if (dummyAt) {
    dummy = new TrainingDummy(sim.physics, sim.motor.baseTuning.collision, sim.combatTuning,
      sim.events, { position: [0, 0, -dummyAt], yawDeg: 180 });
    sim.combat.add(dummy);
  }
  sim.place(0, 0, 0);
  const run = (s: number, each?: () => void) =>
    sim.run(s, () => {
      dummy?.tick(SIM_DT);
      each?.();
    });
  const pages = () => sim.projectiles.all.filter((p) => p.alive && p.kind.id.startsWith('page')).length;
  const inDance = () => sim.motor.snapshot.stateId === BREAKDANCE_STATE;
  return { sim, t, run, pages, inDance, dummy };
}

describe('breakdance', () => {
  it('spins and fans pages only while 3 is held', () => {
    const { sim, run, pages, inDance, t } = setup();
    run(0.2);
    expect(pages()).toBe(0);
    sim.hold('ability.d3');
    run(0.5);
    expect(inDance()).toBe(true);
    expect(pages()).toBeGreaterThan(3);
    // About 13 in the air at once at the defaults.
    run(0.6);
    expect(pages()).toBeGreaterThanOrEqual(Math.floor(t.pageLifetime / t.pageInterval) - 3);
    expect(pages()).toBeLessThanOrEqual(Math.ceil(t.pageLifetime / t.pageInterval) + 1);
  });

  it('keeps pages already out flying after release, and fires no new ones', () => {
    const { sim, run, pages, t } = setup();
    sim.hold('ability.d3');
    run(0.6);
    sim.release('ability.d3');
    run(0.05);
    const out = pages();
    expect(out).toBeGreaterThan(0);
    run(0.05);
    expect(pages()).toBeLessThanOrEqual(out); // none added
    run(t.pageLifetime + 0.1);
    expect(pages()).toBe(0);
  });

  it('clears every lock on release and hands control back', () => {
    const { sim, run, inDance, t } = setup();
    sim.hold('ability.d3');
    run(0.5);
    expect(sim.fighter.gate.isRunning('breakdance')).toBe(true);
    expect(sim.fighter.gate.allows('book')).toBe(false); // '*': nothing else starts
    sim.release('ability.d3');
    run(t.breakdanceRecovery + 0.15);
    expect(inDance()).toBe(false);
    expect(sim.motor.snapshot.stateId).toBe('ground');
    expect(sim.fighter.gate.isRunning('breakdance')).toBe(false);
    expect(sim.fighter.gate.allows('book')).toBe(true);
  });

  it('ignores jump and dodge until it ends', () => {
    const { sim, run, inDance } = setup();
    sim.hold('ability.d3');
    run(0.3);
    sim.hold('jump');
    run(0.2);
    sim.release('jump');
    expect(inDance()).toBe(true);
    expect(sim.motor.position.y).toBeLessThan(0.05);
  });

  it('starts with the book out, fires pages from it, and keeps it out until the end', () => {
    const { sim, run, inDance, t } = setup();
    const book = sim.fighter.abilityModules.find((m) => m.id === BOOK_ID) as BookAbility;
    sim.hold('ability.primary');
    sim.step();
    sim.release('ability.primary');
    run(0.1);
    expect(book.entity.phase).toBe('out');
    sim.hold('ability.d3');
    run(3);
    expect(inDance()).toBe(true);
    expect(book.entity.phase).toBe('hover');
    const at = book.entity.position.clone();
    const pages = sim.projectiles.all.filter((p) => p.alive && p.kind.id.startsWith('page'));
    expect(pages.length).toBeGreaterThan(0);
    // Pages leave from the book, far from his feet.
    expect(at.distanceTo(sim.motor.position)).toBeGreaterThan(3);
    sim.hold('ability.primary');
    sim.step();
    sim.release('ability.primary'); // a click during the windmill does not recall it
    expect(book.entity.phase).toBe('hover');
    sim.release('ability.d3');
    const seen = new Set<string>();
    run(t.breakdanceRecovery + 3, () => seen.add(book.entity.phase));
    expect(seen.has('back')).toBe(true);
    expect(book.entity.phase).toBe('held');
  });

  it('stops by itself at the longest spin, then waits out its cooldown', () => {
    const { sim, run, inDance, t } = setup();
    sim.hold('ability.d3');
    run(t.breakdanceMaxTime + t.breakdanceRecovery + 0.3);
    expect(inDance()).toBe(false);
    run(0.2);
    expect(inDance()).toBe(false); // still held, but in cooldown
    run(t.breakdanceCooldown + 0.2);
    expect(inDance()).toBe(true);
  });

  it('hits a dummy in front with pages', () => {
    const { sim, run, dummy } = setup(5);
    sim.hold('ability.d3');
    run(3.5);
    expect(dummy!.percent).toBeGreaterThan(0);
  });
});

describe('page jitter', () => {
  it('is the same every time and stays within the spread', () => {
    for (let i = 0; i < 200; i++) {
      expect(yawJitter(i, 25)).toBe(yawJitter(i, 25));
      expect(Math.abs(yawJitter(i, 25))).toBeLessThanOrEqual(12.5);
      expect(Math.abs(elevationJitter(i, 25))).toBeLessThanOrEqual(6.25);
      expect(elevationJitter(i, 25)).toBeCloseTo(yawJitter(i, 25) / 2);
    }
    expect(pageNoise(1)).not.toBe(pageNoise(2));
  });
});
