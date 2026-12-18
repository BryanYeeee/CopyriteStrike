import RAPIER from '@dimforge/rapier3d-compat';
import { Vector3 } from 'three';
import { beforeAll, describe, expect, it } from 'vitest';
import { SIM_DT } from '../../../core/constants';
import { SOLIDS } from '../../../physics/collisionGroups';
import { createHit } from '../../../physics/PhysicsWorld';
import { createSim, testLevel } from '../../../movement/testHarness';
import { jchrist } from '../definition';
import { Book } from './Book';
import { BOOK_ID, type BookAbility } from './BookAbility';
import { segmentDiscEntry } from './disc';
import { bookSection, type BookTuning } from './tuning';

beforeAll(async () => {
  await RAPIER.init();
});

function setup() {
  const sim = createSim({ def: jchrist, level: testLevel([]) });
  const module = sim.fighter.abilityModules.find((m) => m.id === BOOK_ID) as BookAbility;
  const tuning = sim.store.sections({ owner: 'jchrist' }).find((s) => s.key === 'jchrist.book')!
    .values as unknown as BookTuning;
  sim.place(0, 0, 0);
  /** How far down from `above` metres over the book the first solid is. */
  const hit = createHit();
  const solidBelow = (above: number): number => {
    const b = module.entity.position;
    return sim.physics.raycast(new Vector3(b.x, b.y + above, b.z), new Vector3(0, -1, 0), 50, SOLIDS, hit)
      ? hit.distance : -1;
  };
  /** Hold LMB until the book is hovering and has settled. */
  const hover = () => {
    sim.hold('ability.primary');
    sim.run((Math.PI * tuning.bookReach) / tuning.bookSpeed + 0.9);
  };
  return { sim, module, book: module.entity, tuning, solidBelow, hover };
}

describe('hovering book', () => {
  it('stops at the far point, straight ahead at the reach', () => {
    const { book, hover, tuning } = setup();
    hover();
    expect(book.phase).toBe('hover');
    expect(Math.abs(book.position.x)).toBeLessThan(1.6); // the aim converges from his hand
    expect(-book.position.z).toBeCloseTo(tuning.bookReach, 0);
  });

  it('carries a platform he can stand on, and takes it away when it leaves', () => {
    const { sim, book, hover, solidBelow } = setup();
    hover();
    // The first solid below a point 6 m over the book is the platform's top.
    // Its top is just under the book.
    expect(solidBelow(6)).toBeCloseTo(6.02, 1);
    const top = book.position.y - 0.02;
    sim.fighter.motor.teleport(new Vector3(book.position.x, top + 0.02, book.position.z));
    sim.run(0.6);
    expect(sim.motor.position.y).toBeCloseTo(top, 1);
    expect(sim.motor.velocity.y).toBeCloseTo(0, 1);
    sim.fighter.motor.teleport(new Vector3(0, 0, 0));
    sim.release('ability.primary');
    sim.run(0.3);
    // Only the floor is left under it.
    expect(solidBelow(6)).toBeGreaterThan(6 + book.position.y - 0.5);
  });

  it('lets him pass up through it from below, but not stand inside it', () => {
    const { sim, book, hover } = setup();
    hover();
    // Directly under it, his head is inside the slab: nothing pushes him.
    sim.fighter.motor.teleport(new Vector3(book.position.x, 0, book.position.z));
    sim.run(0.5);
    expect(sim.motor.position.y).toBeCloseTo(0, 1);
    // Feet above its top: it is solid again and he stands on it.
    sim.fighter.motor.teleport(new Vector3(book.position.x, book.position.y + 0.3, book.position.z));
    sim.run(0.6);
    expect(sim.motor.position.y).toBeCloseTo(book.position.y - 0.02, 1);
  });

  it('is blessed by holy water and spun up by wine', () => {
    const { sim, book, hover, tuning } = setup();
    hover();
    const spin = book.spinRate;
    const size = book.scale;
    sim.hold('ability.secondary'); // holy flasks: held RMB throws on, one every 0.2 s
    sim.run(1.2);
    sim.release('ability.secondary');
    expect(book.blessing).toBeGreaterThan(0);
    sim.run(0.6);
    expect(book.scale).toBeGreaterThan(size * 1.2);
    expect(book.scale).toBeCloseTo(book.maxScale, 0);
    expect(book.spinRate).toBeCloseTo(spin); // holy water doesn't spin it

    sim.hold('ability.d2');
    sim.run(SIM_DT);
    sim.release('ability.d2');
    sim.run(0.8);
    sim.look.pitch = 0.2; // wine falls short of a smaller book unless it is lobbed
    sim.hold('ability.secondary');
    sim.run(1.5);
    sim.release('ability.secondary');
    expect(book.wineBoost).toBeGreaterThan(0);
    expect(book.spinRate).toBeGreaterThan(spin);
    expect(book.spinRate).toBeLessThanOrEqual(tuning.bookHoverSpinMax * Math.PI * 2 + 1e-6);
  });

  it('goes back to normal once it is caught', () => {
    const { sim, book, hover } = setup();
    hover();
    book.bless();
    book.addWine();
    sim.release('ability.primary');
    sim.run(4);
    expect(book.phase).toBe('held');
    expect(book.blessing).toBe(0);
    expect(book.wineBoost).toBe(0);
  });
});

describe('book blessing (pure)', () => {
  const noWorld = { castSphere: () => false, raycast: () => false };
  const victim = { position: new Vector3(0, 0, 0), height: 1.8, radius: 0.35 };
  function pure() {
    let hits = 0;
    const combat = {
      forEachInRadius: (_p: Vector3, _r: number, _o: string, cb: (c: unknown) => void) => cb(victim),
      dealHit: () => { hits++; },
      damageCover: () => {},
    };
    const t = Object.fromEntries(Object.entries(bookSection.params).map(([k, p]) => [k, p.def])) as unknown as BookTuning;
    const book = new Book(t, noWorld as never, combat as never);
    book.keep = true;
    book.throw(new Vector3(0, 0, 0), new Vector3(0, 0, -1), new Vector3(1, 0, 0));
    const far = new Vector3(0, 0, 500);
    const run = (s: number) => { for (let i = 0; i < Math.round(s / SIM_DT); i++) book.tick(SIM_DT, far, 'x'); };
    run(1);
    victim.position.copy(book.position).setY(0.5);
    return { book, t, run, hits: () => hits, clear: () => { hits = 0; } };
  }

  it('grows with each holy flask up to the cap, and eases there', () => {
    const { book, t, run } = pure();
    expect(book.phase).toBe('hover');
    const base = t.bookMaxScale;
    book.bless();
    expect(book.maxScale).toBeCloseTo(base * (1 + t.bookBlessGrow));
    run(0.6);
    expect(book.scale).toBeCloseTo(book.maxScale, 1);
    for (let i = 0; i < 40; i++) book.bless();
    expect(book.maxScale).toBeCloseTo(base * t.bookBlessMax);
  });

  it('spins faster with wine, up to the cap', () => {
    const { book, t, run } = pure();
    run(0.1);
    expect(book.spinRate).toBeCloseTo(t.bookHoverSpin * Math.PI * 2);
    book.addWine();
    run(0.1);
    expect(book.spinRate).toBeCloseTo((t.bookHoverSpin + t.bookWineSpin) * Math.PI * 2);
    for (let i = 0; i < 40; i++) book.addWine();
    run(0.1);
    expect(book.spinRate).toBeCloseTo(t.bookHoverSpinMax * Math.PI * 2);
  });

  it('hits a target once per half turn, so a faster book hits more often', () => {
    const slow = pure();
    slow.clear();
    slow.run(2);
    const base = slow.hits();
    expect(base).toBeGreaterThanOrEqual(2 * 2 * slow.t.bookHoverSpin - 1);
    expect(base).toBeLessThanOrEqual(2 * 2 * slow.t.bookHoverSpin + 1);
    const fast = pure();
    fast.book.addWine();
    fast.book.addWine();
    fast.run(0.1);
    fast.clear();
    fast.run(2);
    expect(fast.hits()).toBeGreaterThan(base * 1.5);
  });
});

describe('segmentDiscEntry', () => {
  const at = (ax: number, ay: number, az: number, bx: number, by: number, bz: number) =>
    segmentDiscEntry(ax, ay, az, bx, by, bz, 0, 0, 0, 3, 0.5);

  it('finds where a step falls through the disc', () => {
    expect(at(1, 2, 0, 1, -2, 0)).toBeCloseTo(0.375); // y = 0.5 is 1.5 of 4 down
  });
  it('misses outside the radius, and above or below the slab', () => {
    expect(at(4, 2, 0, 4, -2, 0)).toBe(-1);
    expect(at(1, 2, 0, 1, 1, 0)).toBe(-1);
    expect(at(1, -1, 0, 1, -3, 0)).toBe(-1);
  });
  it('catches a level step that enters the rim', () => {
    expect(at(-5, 0, 0, 0, 0, 0)).toBeCloseTo(0.4); // x = -3 is 2 of 5 along
  });
  it('is 0 when it starts inside', () => {
    expect(at(0, 0, 0, 0.1, 0, 0)).toBe(0);
  });
});
