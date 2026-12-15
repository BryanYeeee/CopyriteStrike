import RAPIER from '@dimforge/rapier3d-compat';
import { Vector3 } from 'three';
import { beforeAll, describe, expect, it } from 'vitest';
import { TrainingDummy } from '../../../combat/dummy/TrainingDummy';
import { SIM_DT } from '../../../core/constants';
import { box, createSim, testLevel } from '../../../movement/testHarness';
import { jchrist } from '../definition';
import { Book } from './Book';
import { BOOK_ID, type BookAbility } from './BookAbility';
import { bookSection, type BookTuning } from './tuning';

beforeAll(async () => {
  await RAPIER.init();
});

function setup(options: { wallAt?: number; dummyAt?: number } = {}) {
  const solids = options.wallAt ? [box([0, 5, -options.wallAt], [20, 10, 1])] : [];
  const sim = createSim({ def: jchrist, level: testLevel(solids) });
  const module = sim.fighter.abilityModules.find((m) => m.id === BOOK_ID) as BookAbility;
  const tuning = sim.store.sections({ owner: 'jchrist' }).find((s) => s.key === 'jchrist.book')!
    .values as unknown as BookTuning;
  const hits: { ability: string; damage: number }[] = [];
  sim.events.on('combat:hit', (h) => hits.push(h));
  let dummy: TrainingDummy | null = null;
  if (options.dummyAt) {
    dummy = new TrainingDummy(sim.physics, sim.motor.baseTuning.collision, sim.combatTuning,
      sim.events, { position: [0, 0, -options.dummyAt], yawDeg: 180 });
    sim.combat.add(dummy);
  }
  sim.place(0, 0, 0);
  const run = (seconds: number, each?: () => void) =>
    sim.run(seconds, () => {
      dummy?.tick(SIM_DT);
      each?.();
    });
  const lmb = () => {
    sim.hold('ability.primary');
    run(SIM_DT);
    sim.release('ability.primary');
  };
  const throws: string[] = [];
  sim.events.on('ability:used', (e) => e.ability === BOOK_ID && throws.push(e.variant ?? ''));
  return { sim, module, book: module.entity, tuning, hits, dummy, run, lmb, throws };
}

describe('book', () => {
  it('goes out, comes back and lands in his hand while he runs', () => {
    const { sim, module, book, run, lmb, throws } = setup();
    sim.hold('move.forward');
    lmb();
    expect(book.phase).toBe('out');
    let last = book.position.clone();
    let worst = 0;
    run(4, () => {
      worst = Math.max(worst, book.position.distanceTo(last));
      last = book.position.clone();
    });
    expect(module.held).toBe(true);
    expect(throws).toEqual(['throw', 'catch']);
    // Never faster than its fastest legitimate step (it may double its speed late on).
    expect(worst).toBeLessThan(26 * 4 * SIM_DT);
    expect(sim.fighter.gate.isRunning('bookOut')).toBe(false);
  });

  it('grows going out and shrinks coming home', () => {
    const { book, run, lmb, tuning } = setup();
    lmb();
    let peak = 1;
    run(0.5, () => (peak = Math.max(peak, book.scale)));
    expect(peak).toBeGreaterThan(2);
    expect(peak).toBeLessThanOrEqual(tuning.bookMaxScale + 1e-6);
    run(4);
    expect(book.scale).toBe(1);
  });

  it('hits the dummy once going out and once coming back, no more', () => {
    const { hits, run, lmb, dummy, tuning } = setup({ dummyAt: 6 });
    lmb();
    run(4);
    const mine = hits.filter((h) => h.ability === 'jchrist.book');
    expect(mine.length).toBeLessThanOrEqual(2);
    expect(mine.length).toBeGreaterThan(0);
    expect(mine[0]!.damage).toBe(tuning.bookDamage);
    expect(dummy!.percent).toBeGreaterThan(0);
  });

  it('is sent back by a wall, well before its time is up', () => {
    const { book, run, lmb, tuning } = setup({ wallAt: 5 });
    lmb();
    let backAt = Infinity;
    run(1, () => {
      if (book.phase === 'back' && backAt === Infinity) backAt = book.flightTime;
    });
    expect(backAt).toBeLessThan(tuning.bookOutTime);
  });

  it('recalls on LMB while out and never throws a second book', () => {
    const { book, run, lmb, throws } = setup();
    lmb();
    run(0.1);
    lmb();
    expect(book.phase).toBe('back');
    lmb(); // returning: nothing happens
    run(3);
    expect(throws.filter((t) => t === 'throw')).toHaveLength(1);
    lmb(); // in hand again: throws anew
    expect(throws.filter((t) => t === 'throw')).toHaveLength(2);
  });

  it('is back in his hand after a respawn', () => {
    const { sim, module, lmb, run } = setup();
    lmb();
    run(0.2);
    sim.fighter.respawn();
    expect(module.held).toBe(true);
    expect(sim.fighter.gate.isRunning('bookOut')).toBe(false);
  });
});

describe('book return', () => {
  const noWorld = { castSphere: () => false, raycast: () => false };
  const noCombat = { forEachInRadius: () => {} };

  function pure() {
    const store = { ...Object.fromEntries(Object.entries(bookSection.params).map(([k, p]) => [k, p.def])) };
    return new Book(store as unknown as BookTuning, noWorld as never, noCombat as never);
  }

  it('speeds up and turns faster once it has been coming home too long', () => {
    const book = pure();
    book.throw(new Vector3(), new Vector3(0, 0, -1));
    book.recall();
    const far = new Vector3(0, 0, 500);
    const speedAt = (seconds: number) => {
      for (let i = 0; i < Math.round(seconds / SIM_DT); i++) book.tick(SIM_DT, far, 'x');
      return book.velocity.length();
    };
    const base = speedAt(0.5);
    expect(base).toBeCloseTo(42);
    const late = speedAt(2.5); // 3 s home: 2 s past the 1 s mark
    expect(late).toBeCloseTo(42 * 4, 0);
  });

  it('swings round in an arc instead of reversing on the spot', () => {
    const book = pure();
    book.throw(new Vector3(), new Vector3(0, 0, -1));
    book.recall();
    const behind = new Vector3(0, 0, 5);
    book.tick(SIM_DT, behind, 'x');
    expect(book.velocity.z).toBeLessThan(0); // still heading the old way a moment later
    for (let i = 0; i < 240 && book.phase === 'back'; i++) book.tick(SIM_DT, behind, 'x');
    expect(book.phase).toBe('held');
  });

  describe('holding LMB', () => {
    it('keeps the book out, hovering and spinning fast, until released', () => {
      const { sim, module, tuning } = setup();
      sim.hold('ability.primary');
      sim.run(tuning.bookOutTime + 1.5);
      const book = module.entity;
      expect(book.phase).toBe('hover');
      expect(book.spinRate).toBeCloseTo(tuning.bookHoverSpin * Math.PI * 2);
      expect(book.spinRate).toBeGreaterThan(tuning.bookSpin * Math.PI * 2);
      const at = book.position.clone();
      sim.run(0.5);
      expect(book.position.distanceTo(at)).toBeLessThan(1e-6);
      sim.release('ability.primary');
      const seen = new Set<string>();
      sim.run(3, () => seen.add(book.phase));
      expect(seen.has('back')).toBe(true);
      expect(book.phase).toBe('held');
    });

    it('a tap still comes home on its own', () => {
      const { sim, module, tuning } = setup();
      sim.hold('ability.primary');
      sim.step();
      sim.release('ability.primary');
      const seen = new Set<string>();
      sim.run(tuning.bookOutTime + 3, () => seen.add(module.entity.phase));
      expect(seen.has('hover')).toBe(false);
      expect(module.entity.phase).toBe('held');
    });
  });
});
