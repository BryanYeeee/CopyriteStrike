import RAPIER from '@dimforge/rapier3d-compat';
import { Vector3 } from 'three';
import { beforeAll, describe, expect, it } from 'vitest';
import { createSim } from '../../../movement/testHarness';
import { george } from '../definition';
import type { GeorgeBody } from '../GeorgeBody';
import { GroundPatchesAbility, PATCHES_ID, WATER_PATCH } from '../mud/GroundPatchesAbility';

beforeAll(async () => {
  await RAPIER.init();
});

function setup() {
  const sim = createSim({ def: george });
  const patches = sim.fighter.abilityModules.find((m) => m.id === PATCHES_ID) as GroundPatchesAbility;
  const body = sim.fighter.abilityModules.find((m) => m.id === 'george.body') as GeorgeBody;
  sim.place(0, 0, 0);
  const water = () => patches.patches.all.filter((p) => p.alive && p.kind.id === WATER_PATCH);
  const cry = () => {
    sim.hold('ability.d1');
    sim.step();
    sim.release('ability.d1');
  };
  return { sim, patches, body, water, cry };
}

describe('Cry', () => {
  it('leaves cryPatches water patches over the cast, at the same places every time', () => {
    const a = setup();
    a.cry();
    a.sim.run(1);
    const b = setup();
    b.cry();
    b.sim.run(1);
    expect(a.water()).toHaveLength(10);
    const key = (s: ReturnType<typeof setup>) =>
      s.water().map((p) => `${p.position.x.toFixed(3)},${p.position.z.toFixed(3)}`);
    expect(key(a)).toEqual(key(b));
  });

  it('puts the patches down spread over the cast, not all at once', () => {
    const c = setup();
    c.cry();
    c.sim.run(0.2);
    expect(c.water().length).toBeGreaterThan(0);
    expect(c.water().length).toBeLessThan(10);
  });

  it('runs the cooldown, then casts again', () => {
    const c = setup();
    c.cry();
    c.sim.run(1);
    c.cry();
    c.sim.run(1);
    expect(c.water()).toHaveLength(10); // still the first ten: the second press was ignored
    c.sim.run(8);
    c.cry();
    c.sim.run(1);
    expect(c.water().length).toBeGreaterThan(0);
  });

  it('skips patches with no floor under them', () => {
    const c = setup();
    c.sim.motor.teleport(new Vector3(0, 200, 0)); // nothing under the fountain
    c.cry();
    c.sim.run(1);
    expect(c.water().length).toBe(0);
  });

  it('boosts the walk and hop caps while standing in water, and drops back after the afterglow', () => {
    const c = setup();
    expect(c.body.waterBoost).toBe(1);
    c.cry();
    c.sim.run(1);
    expect(c.body.waterBoost).toBe(1.25); // the first patch is near his feet or close; stand on one
    const p = c.water()[0]!;
    c.sim.place(p.position.x, 0, p.position.z);
    c.sim.run(0.1);
    expect(c.body.waterBoost).toBe(1.25);
    c.sim.place(40, 0, 40);
    c.sim.run(1.2);
    expect(c.body.waterBoost).toBe(1.25); // inside the 1.5 s afterglow
    c.sim.run(0.6);
    expect(c.body.waterBoost).toBe(1);
  });

  it("another owner's water patches never boost him", () => {
    const c = setup();
    c.patches.patches.spawn(
      { id: WATER_PATCH, radius: 5, lifetime: 6, max: 24 }, new Vector3(0, 0.02, 0),
      new Vector3(0, 1, 0), 'enemy', 1, 0);
    c.sim.run(0.2);
    expect(c.body.waterBoost).toBe(1);
  });
});
