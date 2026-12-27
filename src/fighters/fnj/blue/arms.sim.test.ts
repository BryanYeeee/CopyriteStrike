import RAPIER from '@dimforge/rapier3d-compat';
import { Vector3 } from 'three';
import { beforeAll, describe, expect, it } from 'vitest';
import { TrainingDummy } from '../../../combat/dummy/TrainingDummy';
import { box, createSim, testLevel } from '../../../movement/testHarness';
import type { Solid } from '../../../world/levelTypes';
import { fnj } from '../definition';
import type { Forms } from '../forms/Forms';

beforeAll(async () => { await RAPIER.init(); });

/** J in Blue Form, 3 m up, with F out of the way far below and to the side. */
function setup(spots: readonly (readonly [number, number, number])[], solids: Solid[] = []) {
  const sim = createSim({ def: fnj, level: testLevel(solids) });
  const { blue } = sim.fighter.abilityModules.find((m) => m.id === 'fnj.forms') as unknown as Forms;
  const hits: { target: string; ability: string; launchSpeed: number }[] = [];
  sim.events.on('combat:hit', (e) => hits.push(e));
  const dummies = spots.map((position, i) => {
    const d = new TrainingDummy(sim.physics, sim.motor.baseTuning.collision, sim.combatTuning, sim.events,
      { position: [...position], yawDeg: 180 }, { id: `d${i}`, teamId: 'enemy' });
    return d;
  });
  const run = (seconds: number, each?: () => void) => {
    for (let i = 0; i < Math.round(seconds * 60); i++) { sim.step(); for (const d of dummies) d.tick(1 / 60); each?.(); }
  };
  const tap = (slot: 'd1' | 'd4') => { sim.hold(`ability.${slot}`); run(1 / 60); sim.release(`ability.${slot}`); };
  sim.place(0, 0, 60);
  tap('d1');
  run(0.5);
  tap('d4');
  sim.fighter.motor.teleport(new Vector3(0, 3, 0));
  run(0.1);
  for (const d of dummies) sim.combat.add(d);
  const held = () => dummies.filter((d) => d.reel).length;
  return { sim, blue, hits, dummies, run, tap, held };
}
const RING = [[6, 0, 0], [-6, 0, 0], [0, 0, 7], [0, 0, -7], [5, 0, 5], [-5, 0, 5], [9, 0, -6]] as const;

describe('the arms', () => {
  it('catch the nearest five, pull them round him and carry them along', () => {
    const { sim, dummies, run, held } = setup([...RING, [30, 0, 0]]);
    sim.hold('ability.secondary');
    run(0.05);
    expect(held()).toBe(5);
    expect(dummies[7]!.reel).toBeNull();
    expect(dummies[6]!.reel).toBeNull(); // the farthest of those in reach
    run(0.5);
    expect(held()).toBe(5);
    sim.hold('move.forward', 'jump');
    run(1);
    expect(sim.fighter.position.length()).toBeGreaterThan(10);
    for (const d of dummies.filter((c) => c.reel)) expect(d.position.distanceTo(sim.fighter.position)).toBeLessThan(5);
  });

  const ends: Record<string, (rig: ReturnType<typeof setup>) => void> = {
    'letting go': ({ sim }) => sim.release('ability.secondary'),
    'the time limit': ({ run }) => run(3),
    'the end of the form': ({ tap }) => tap('d4'),
    'the form running out': ({ blue }) => { blue.timeLeft = 0; },
    'being launched': ({ sim }) => sim.fighter.launch(new Vector3(3, 5, 0), 0.4, 0),
    'a respawn': ({ sim }) => sim.fighter.respawn(),
  };
  it.each(Object.keys(ends))('everyone is freed by %s, with no speed of their own', (how) => {
    const rig = setup(RING);
    rig.sim.hold('ability.secondary');
    rig.run(0.4);
    expect(rig.held()).toBe(5);
    ends[how]!(rig);
    rig.run(1 / 30);
    expect(rig.held()).toBe(0);
    for (const d of rig.dummies) expect(Math.hypot(d.velocity.x, d.velocity.z)).toBeLessThan(0.5);
    rig.run(0.5);
    expect(rig.held()).toBe(0);
  });

  it('let go and grab again at once, for whoever is nearest now', () => {
    const { sim, run, held, dummies } = setup([[6, 0, 0], [-6, 0, 0], [0, 0, 14]]);
    dummies[2]!.position.set(0, 0, 30);
    sim.hold('ability.secondary'); run(0.5);
    expect(held()).toBe(2);
    dummies[2]!.position.set(0, 1, 7);
    sim.release('ability.secondary'); run(1 / 60);
    expect(held()).toBe(0);
    sim.hold('ability.secondary'); run(1 / 30);
    expect(held()).toBe(3);
  });

  it('can be given a cooldown, which only a catch starts', () => {
    const { sim, run, held, dummies, blue } = setup([[0, 0, -40]]);
    blue.tuning.armCooldown = 3;
    const status = () => sim.fighter.abilityStatus('secondary')!;
    sim.hold('ability.secondary'); run(1); sim.release('ability.secondary'); run(0.05);
    expect(status()).toMatchObject({ label: 'Arms', cooldown: 0 });
    sim.hold('ability.secondary', 'move.forward'); run(2);
    expect(held()).toBe(1); // they keep reaching while it is held
    sim.releaseAll(); run(0.05);
    expect(status().cooldown).toBeGreaterThan(0.9);
    sim.hold('ability.secondary'); run(0.5);
    expect(dummies[0]!.reel).toBeNull();
    run(3);
    expect(held()).toBe(1);
  });

  it('don’t reach through walls', () => {
    const { sim, run, held } = setup([[0, 0, -8], [0, 0, 6]], [box([0, 5, -4], [30, 10, 1])]);
    sim.hold('ability.secondary');
    run(0.3);
    expect(held()).toBe(1);
  });
});

describe('the flurry', () => {
  it('hits everyone round him every tick, and the eighth launches them', () => {
    const { sim, run, hits, dummies } = setup([[2, 2, 0], [-2, 2, 0], [16, 0, 0]]);
    sim.hold('ability.primary');
    run(6 * 0.18 + 0.02); // seven hits
    const on = (id: string) => hits.filter((h) => h.target === id);
    expect(on('d2')).toHaveLength(0);
    run(0.25);
    const a = on('d0');
    expect(a.length).toBeGreaterThanOrEqual(6);
    expect(Math.max(...a.map((h) => h.launchSpeed))).toBeGreaterThan(8);
    run(0.6);
    // The next round doesn't catch them on the way out.
    expect(dummies[0]!.position.distanceTo(sim.fighter.position)).toBeGreaterThan(7);
  });

  it('tears into whoever the arms hold without shaking them loose', () => {
    const { sim, run, hits, held, dummies } = setup(RING.slice(0, 5));
    sim.hold('ability.secondary');
    run(0.4);
    sim.hold('ability.primary');
    run(2);
    expect(held()).toBe(5);
    for (const d of dummies) {
      expect(hits.filter((h) => h.target === d.id).length).toBeGreaterThan(9);
      expect(d.percent).toBeGreaterThan(25);
    }
  });
});
