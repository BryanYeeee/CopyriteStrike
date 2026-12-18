import RAPIER from '@dimforge/rapier3d-compat';
import { beforeAll, describe, expect, it } from 'vitest';
import { TrainingDummy } from '../../../combat/dummy/TrainingDummy';
import { SIM_DT } from '../../../core/constants';
import { createSim } from '../../../movement/testHarness';
import { BOOK_ID, type BookAbility } from '../book/BookAbility';
import { jchrist } from '../definition';
import { BREAKDANCE_ID } from './BreakdanceAbility';
import { BREAKDANCE_STATE, type BreakdanceState } from './BreakdanceState';
import type { BookTuning } from '../book/tuning';
import type { BreakdanceTuning } from './tuning';

beforeAll(async () => {
  await RAPIER.init();
});

function setup(dummyAt?: number) {
  const sim = createSim({ def: jchrist });
  const t = sim.store.sections({ owner: 'jchrist' }).find((s) => s.key === 'jchrist.breakdance')!
    .values as unknown as BreakdanceTuning;
  const module = sim.fighter.abilityModules.find((m) => m.id === BREAKDANCE_ID) as unknown as { state: BreakdanceState };
  const book = (sim.fighter.abilityModules.find((m) => m.id === BOOK_ID) as BookAbility).entity;
  let dummy: TrainingDummy | null = null;
  if (dummyAt) {
    dummy = new TrainingDummy(sim.physics, sim.motor.baseTuning.collision, sim.combatTuning,
      sim.events, { position: [0, 0, -dummyAt], yawDeg: 180 });
    sim.combat.add(dummy);
  }
  sim.place(0, 0, 0);
  const run = (s: number, each?: () => void) => sim.run(s, () => { dummy?.tick(SIM_DT); each?.(); });
  const hits: { ability: string }[] = [];
  sim.events.on('combat:hit', (h) => hits.push(h));
  const state = () => module.state;
  const dancing = () => sim.motor.snapshot.stateId === BREAKDANCE_STATE;
  const jump = () => { sim.hold('jump'); run(SIM_DT); sim.release('jump'); };
  const pages = (id: string) => sim.projectiles.all.filter((p) => p.alive && p.kind.id === id);
  return { sim, t, run, state, dancing, jump, book, hits, dummy, pages };
}

describe('air spin', () => {
  it('starts in the air as a T-pose spin, with gravity scaled down', () => {
    const { sim, t, run, jump, dancing, state } = setup();
    jump();
    run(0.25);
    expect(sim.motor.snapshot.grounded).toBe(false);
    sim.hold('ability.d3');
    run(SIM_DT * 2);
    expect(dancing()).toBe(true);
    expect(state().phase).toBe('air');
    expect(sim.motor.snapshot.pose).toBe('jchrist.breakdanceAir');
    const gravity = sim.motor.baseTuning.air.gravity;
    const v0 = sim.motor.velocity.y;
    run(0.2);
    const dropped = v0 - sim.motor.velocity.y;
    expect(dropped).toBeCloseTo(gravity * t.airSpinGravity * 0.2, 0);
    expect(dropped).toBeLessThan(gravity * 0.2 * 0.95);
  });

  it('spins at airSpinRate and throws pages while it does', () => {
    const { sim, t, run, jump, state, pages } = setup();
    jump();
    run(0.2);
    sim.hold('ability.d3');
    run(0.1);
    const a = state().angle;
    run(0.1);
    expect((state().angle - a) / 0.1).toBeCloseTo(t.airSpinRate * Math.PI * 2, 0);
    expect(pages('page').length).toBeGreaterThan(2);
  });

  it('ignores jump and roll while it spins', () => {
    const { sim, run, jump, dancing } = setup();
    jump();
    run(0.2);
    sim.hold('ability.d3');
    run(0.1);
    const vy = sim.motor.velocity.y;
    jump();
    sim.hold('sprintDodge');
    run(SIM_DT);
    sim.release('sprintDodge');
    expect(dancing()).toBe(true);
    expect(sim.motor.velocity.y).toBeLessThanOrEqual(vy);
  });

  it('lands into the windmill with the angle carried over, never jumping', () => {
    const { sim, run, jump, dancing, state } = setup();
    jump();
    run(0.15);
    sim.hold('ability.d3');
    let last = state().angle;
    let widest = 0;
    let landed = false;
    run(2, () => {
      if (!dancing()) return;
      widest = Math.max(widest, Math.abs(state().angle - last));
      last = state().angle;
      if (state().phase === 'spin') landed = true;
    });
    expect(landed).toBe(true);
    expect(sim.motor.snapshot.pose).toBe('jchrist.breakdance');
    expect(sim.motor.snapshot.grounded).toBe(true);
    // The fastest it ever turns in a tick is the windmill's rate.
    expect(widest).toBeLessThan(2 * Math.PI * 2 * SIM_DT + 1e-6);
    expect(last).toBeGreaterThan(Math.PI * 2); // it kept counting up across the landing
  });

  it('letting go in the air falls on as normal and starts the cooldown', () => {
    const { sim, run, jump, dancing } = setup();
    jump();
    run(0.2);
    sim.hold('ability.d3');
    run(0.15);
    sim.release('ability.d3');
    run(SIM_DT * 3);
    expect(dancing()).toBe(false);
    expect(sim.motor.snapshot.stateId).toBe('air');
    sim.hold('ability.d3');
    run(0.1);
    expect(dancing()).toBe(false); // cooling down
  });
});

describe('pages from the hovering book', () => {
  /** Hold the book out, then start the windmill. */
  function hovering() {
    const s = setup();
    s.sim.hold('ability.primary');
    const speed = (s.sim.store.sections({ owner: 'jchrist' }).find((x) => x.key === 'jchrist.book')!.values as unknown as BookTuning).bookSpeed;
    s.run((Math.PI * 16) / speed + 0.9);
    expect(s.book.phase).toBe('hover');
    s.sim.hold('ability.d3');
    s.run(1.5);
    return s;
  }

  it('leave its blade ends: pagesPerTurn a turn, faster with wine, never above the cap', () => {
    const slow = hovering();
    const rate = (n: number) => n / slow.t.pageLifetime; // pages alive ≈ rate × lifetime
    const perSecond = rate(slow.pages('pageBook').length);
    const want = slow.book.baseHoverSpin * slow.t.pagesPerTurn;
    expect(Math.abs(perSecond - want)).toBeLessThanOrEqual(want * 0.25);
    expect(slow.pages('page')).toHaveLength(0); // none from him

    const fast = hovering();
    for (let i = 0; i < 60; i++) fast.book.addWine(); // far past the spin cap
    fast.run(1.5);
    const fastRate = fast.pages('pageBook').length / fast.t.pageLifetime;
    expect(fastRate).toBeGreaterThan(perSecond * 1.5);
    expect(fastRate).toBeLessThanOrEqual(fast.t.pageMaxRate * 1.1);
  });

  it('are bigger as the book is blessed', () => {
    const { book, t, run, pages } = hovering();
    const small = pages('pageBook')[0]!.kind.radius;
    expect(small).toBeCloseTo(t.pageRadius);
    book.bless();
    book.bless();
    run(0.1);
    expect(pages('pageBook')[0]!.kind.radius).toBeCloseTo(t.pageRadius * book.sizeMultiplier);
    expect(book.sizeMultiplier).toBeGreaterThan(1.6);
  });
});

describe('the sweep', () => {
  it('hits what is in reach even when pages miss, once per re-hit time', () => {
    const { sim, t, run, hits } = setup(3);
    sim.hold('ability.d3');
    run(1.2);
    const sweep = hits.filter((h) => h.ability === 'jchrist.breakdance');
    expect(sweep.length).toBeGreaterThan(0);
    expect(sweep.length).toBeLessThanOrEqual(Math.ceil(1.2 / t.pageSweepRehit) + 1);
  });

  it('does not reach past pageSweepReach', () => {
    // Further than the sweep reaches (the default 4.5 m), and out of the pages' way.
    const { sim, t, run, hits } = setup(8);
    sim.hold('ability.d3');
    run(1.2);
    expect(hits.filter((h) => h.ability === 'jchrist.breakdance')).toHaveLength(0);
    expect(t.pageSweepReach).toBeLessThan(8);
  });
});
