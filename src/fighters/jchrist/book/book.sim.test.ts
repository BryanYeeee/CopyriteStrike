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

/** The outward leg: one full turn of the loop. */
const loopTime = (t: BookTuning) => (Math.PI * t.bookReach) / t.bookSpeed;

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
    // The loop's far point is straight ahead at `bookReach`.
    const { hits, run, lmb, dummy, tuning } = setup({ dummyAt: 16 });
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
    expect(backAt).toBeLessThan(loopTime(tuning) / 2);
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

describe('book loop', () => {
  const noCombat = { forEachInRadius: () => {}, damageCover: () => {} };
  const params = () =>
    Object.fromEntries(Object.entries(bookSection.params).map(([k, p]) => [k, p.def])) as unknown as BookTuning;
  /** A world with a floor at y = 0 and optionally a wall plane at z = -wall. */
  function world(options: { floor?: boolean; wall?: number } = {}) {
    return {
      castSphere: (o: Vector3, r: number, d: Vector3, len: number, _m: number, out: { distance: number; normal: Vector3; collider: null }) => {
        if (options.floor && d.y < -1e-6 && o.y - r + d.y * len <= 0) {
          out.distance = Math.max(0, (o.y - r) / -d.y);
          out.normal.set(0, 1, 0);
          return true;
        }
        if (options.wall !== undefined && d.z < -1e-6 && o.z - r + d.z * len <= -options.wall) {
          out.distance = Math.max(0, (o.z - r + options.wall) / -d.z);
          out.normal.set(0, 0, 1);
          return true;
        }
        return false;
      },
      raycast: (o: Vector3, d: Vector3, _m: number, _k: number, out: { distance: number }) => {
        if (options.floor && d.y < 0) { out.distance = o.y; return true; }
        return false;
      },
    };
  }
  function flyer(w = world()) {
    const t = params();
    return { t, book: new Book(t, w as never, noCombat as never) };
  }

  it('leaves to his right, passes the far point ahead and comes round to the throw point', () => {
    const { t, book } = flyer();
    const start = new Vector3(0, 10, 0);
    book.throw(start, new Vector3(0, 0, -1), new Vector3(1, 0, 0));
    expect(book.velocity.x).toBeCloseTo(t.bookSpeed);
    let farthest = 0;
    let farX = 0;
    let t0 = 0;
    for (let i = 0; i < 400 && book.phase === 'out'; i++, t0 += SIM_DT) {
      book.tick(SIM_DT, new Vector3(0, 10, 500), 'x');
      if (-book.position.z > farthest) { farthest = -book.position.z; farX = book.position.x; }
    }
    expect(farthest).toBeCloseTo(t.bookReach, 0);
    expect(Math.abs(farX)).toBeLessThan(0.6); // the far point is straight ahead
    expect(book.phase).toBe('back'); // a full turn, then home
    expect(book.position.distanceTo(start)).toBeLessThan(1);
  });

  it('tilts the whole loop with the aim', () => {
    const { t, book } = flyer();
    const aim = new Vector3(0, 1, -1).normalize();
    book.throw(new Vector3(0, 10, 0), aim, new Vector3(1, 0, 0));
    let top = 0;
    for (let i = 0; i < 400 && book.phase === 'out'; i++) {
      book.tick(SIM_DT, new Vector3(0, 10, 500), 'x');
      top = Math.max(top, book.position.y - 10);
    }
    expect(top).toBeGreaterThan(t.bookReach * 0.6);
  });

  it('skims the floor instead of stopping or bouncing, and keeps its speed', () => {
    const { t, book } = flyer(world({ floor: true }));
    // Aimed down at the floor, thrown from just above it.
    book.throw(new Vector3(0, 2, 0), new Vector3(0, -0.5, -1).normalize(), new Vector3(1, 0, 0));
    let lowest = 99;
    let skimmed = false;
    for (let i = 0; i < 300 && book.phase === 'out'; i++) {
      book.tick(SIM_DT, new Vector3(0, 10, 500), 'x');
      lowest = Math.min(lowest, book.position.y);
      if (book.position.y < 0.6 * 2) skimmed = true;
      expect(book.velocity.length()).toBeCloseTo(t.bookSpeed, 3);
    }
    expect(skimmed).toBe(true);
    expect(lowest).toBeGreaterThanOrEqual(0.0);
  });

  it('stops dead at a wall, then comes home from rest', () => {
    const { t, book } = flyer(world({ wall: 4 }));
    book.throw(new Vector3(0, 5, 0), new Vector3(0, 0, -1), new Vector3(1, 0, 0));
    let stopped = -1;
    for (let i = 0; i < 400 && stopped < 0; i++) {
      book.tick(SIM_DT, new Vector3(0, 5, 500), 'x');
      if (book.phase === 'back') stopped = i;
    }
    expect(stopped).toBeGreaterThan(0);
    expect(book.velocity.length()).toBe(0); // no reflection
    expect(book.position.z).toBeGreaterThan(-4.01);
    book.tick(SIM_DT, new Vector3(0, 5, 500), 'x');
    expect(book.velocity.length()).toBeLessThan(t.bookReturnSpeed * 0.2); // starting from rest
    for (let i = 0; i < Math.ceil(t.bookRestartTime / SIM_DT) + 2; i++) book.tick(SIM_DT, new Vector3(0, 5, 500), 'x');
    expect(book.velocity.length()).toBeGreaterThan(t.bookReturnSpeed * 0.9);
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
    book.throw(new Vector3(), new Vector3(0, 0, -1), new Vector3(1, 0, 0));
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
    book.throw(new Vector3(), new Vector3(0, 0, -1), new Vector3(1, 0, 0));
    book.recall();
    const behind = new Vector3(-5, 0, 0);
    book.tick(SIM_DT, behind, 'x');
    expect(book.velocity.x).toBeGreaterThan(0); // still heading the old way a moment later
    for (let i = 0; i < 240 && book.phase === 'back'; i++) book.tick(SIM_DT, behind, 'x');
    expect(book.phase).toBe('held');
  });

  describe('holding LMB', () => {
    it('keeps the book out, hovering and spinning fast, until released', () => {
      const { sim, module, tuning } = setup();
      sim.hold('ability.primary');
      sim.run(loopTime(tuning) + 1.5);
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
      sim.run(loopTime(tuning) + 3, () => seen.add(module.entity.phase));
      expect(seen.has('hover')).toBe(false);
      expect(module.entity.phase).toBe('held');
    });
  });
});
