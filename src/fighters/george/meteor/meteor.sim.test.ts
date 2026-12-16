import RAPIER from '@dimforge/rapier3d-compat';
import { Vector3 } from 'three';
import { beforeAll, describe, expect, it } from 'vitest';
import { TrainingDummy } from '../../../combat/dummy/TrainingDummy';
import { SIM_DT } from '../../../core/constants';
import { createSim } from '../../../movement/testHarness';
import { george } from '../definition';

beforeAll(async () => {
  await RAPIER.init();
});

function setup(dummyAt?: [number, number]) {
  const sim = createSim({ def: george });
  sim.store.set('george.meteor', 'meteorCooldown', 5); // the tests are written for the old cooldown
  const dummy = dummyAt
    ? new TrainingDummy(sim.physics, sim.motor.baseTuning.collision, sim.combatTuning, sim.events,
      { position: [dummyAt[0], 0, dummyAt[1]], yawDeg: 0 })
    : null;
  if (dummy) sim.combat.add(dummy);
  const impacts: Vector3[] = [];
  const explosions: number[] = [];
  sim.events.on('ability:used', (e) => {
    if (e.ability === 'george.meteor' && e.variant === 'impact') impacts.push(new Vector3(e.x, e.y, e.z));
  });
  sim.events.on('combat:explosion', (e) => explosions.push(e.radius));
  sim.place(0, 0, 0);
  const run = (s: number) => sim.run(s, () => dummy?.tick(SIM_DT));
  const cast = () => {
    sim.hold('ability.d3');
    sim.step();
    sim.release('ability.d3');
  };
  return { sim, dummy, impacts, explosions, run, cast };
}

describe('Cookie Meteor', () => {
  it('lands on a dummy in front of him and hurts it', () => {
    const c = setup([0, -12]);
    c.run(0.2);
    c.cast();
    c.run(2.5);
    expect(c.impacts).toHaveLength(1);
    expect(c.impacts[0]!.z).toBeLessThan(-10);
    expect(c.dummy!.percent).toBeGreaterThan(5);
    expect(c.explosions).toEqual([4.5]);
  });

  it('with no target, lands on the floor ahead of him at the default distance', () => {
    const c = setup();
    c.run(0.2);
    c.cast();
    c.run(2.5);
    expect(c.impacts).toHaveLength(1);
    expect(c.impacts[0]!.z).toBeCloseTo(-14 + c.sim.motor.position.z, 0);
  });

  it('never targets a dummy outside the cone or range', () => {
    const behind = setup([0, 12]);
    behind.run(0.2);
    behind.cast();
    behind.run(2.5);
    expect(behind.dummy!.percent).toBe(0);
    const far = setup([0, -40]);
    far.run(0.2);
    far.cast();
    far.run(2.5);
    expect(far.dummy!.percent).toBe(0);
    expect(far.impacts[0]!.z).toBeGreaterThan(-20); // the floor ahead instead
  });

  it('the cooldown holds a second cast off, then it comes back', () => {
    const c = setup();
    c.run(0.2);
    c.cast();
    c.run(1);
    c.cast();
    c.run(2);
    expect(c.impacts).toHaveLength(1);
    c.run(3);
    c.cast();
    c.run(2.5);
    expect(c.impacts).toHaveLength(2);
  });
});
