import RAPIER from '@dimforge/rapier3d-compat';
import { Vector3 } from 'three';
import { beforeAll, describe, expect, it } from 'vitest';
import { TrainingDummy } from '../../../combat/dummy/TrainingDummy';
import { SIM_DT } from '../../../core/constants';
import { createSim } from '../../../movement/testHarness';
import { george } from '../definition';
import { OINK_ID, type OinkAbility } from './OinkAbility';

beforeAll(async () => {
  await RAPIER.init();
});

function setup(dummyAt?: [number, number]) {
  const sim = createSim({ def: george });
  const dummy = dummyAt
    ? new TrainingDummy(sim.physics, sim.motor.baseTuning.collision, sim.combatTuning, sim.events,
      { position: [dummyAt[0], 0, dummyAt[1]], yawDeg: 0 })
    : null;
  if (dummy) sim.combat.add(dummy);
  const oinks: number[] = [];
  sim.events.on('ability:used', (e) => e.ability === OINK_ID && oinks.push(sim.motor.simTime));
  sim.place(0, 0, 0);
  const run = (s: number, each?: () => void) => sim.run(s, () => { dummy?.tick(SIM_DT); each?.(); });
  const oink = () => {
    sim.hold('ability.secondary');
    run(SIM_DT);
    sim.release('ability.secondary');
  };
  /** In the air, 200 m up, falling. */
  const fall = () => {
    sim.motor.teleport(new Vector3(0, 200, 0));
    run(0.4);
  };
  return { sim, dummy, oinks, run, oink, fall };
}

describe('Big Oink: the cone', () => {
  it('hits a dummy inside the cone and launches it away', () => {
    const c = setup([0, -5]);
    const sources: string[] = [];
    c.sim.events.on('combat:hit', ({ source }) => sources.push(source));
    c.oink();
    c.run(0.5);
    expect(sources).toEqual([c.sim.fighter.id]);
    expect(c.sim.fighter.percent).toBe(0);
    expect(c.dummy!.percent).toBeGreaterThan(0);
    expect(c.dummy!.position.z).toBeLessThan(-5.5);
  });

  it('misses a dummy outside the cone angle, and one out of range', () => {
    const side = setup([5, 0]);
    side.oink();
    side.run(0.3);
    expect(side.dummy!.percent).toBe(0);
    const far = setup([0, -20]);
    far.oink();
    far.run(0.3);
    expect(far.dummy!.percent).toBe(0);
  });

  it('hits only once per oink', () => {
    const c = setup([0, -4]);
    c.oink();
    c.run(0.5);
    expect(c.dummy!.percent).toBeLessThan(2.01);
  });
});

describe('Big Oink: recoil', () => {
  it('a straight-down oink lifts him out of a fall', () => {
    const c = setup();
    c.fall();
    expect(c.sim.motor.velocity.y).toBeLessThan(-5);
    c.sim.look.pitch = -0.96; // 55° down × the 1.5 pitch gain: straight down
    c.oink();
    c.sim.step();
    expect(c.sim.motor.velocity.y).toBeGreaterThan(10);
  });

  it('later oinks in one airtime push less', () => {
    const c = setup();
    c.fall();
    c.sim.look.pitch = -0.96;
    const rise: number[] = [];
    for (let i = 0; i < 3; i++) {
      const before = c.sim.motor.velocity.y;
      c.oink();
      rise.push(c.sim.motor.velocity.y - before);
      c.run(0.3);
    }
    expect(rise[1]!).toBeLessThan(rise[0]!);
    expect(rise[2]!).toBeLessThan(rise[1]!);
  });

  it('launches from the ground with no coyote jump afterwards', () => {
    const c = setup();
    c.sim.look.pitch = 0.2;
    c.oink();
    c.sim.step();
    expect(c.sim.motor.stateId).toBe('air');
    expect(c.sim.motor.velocity.y).toBeGreaterThanOrEqual(2.5);
    const jumps: unknown[] = [];
    c.sim.events.on('movement:jumped', (e) => jumps.push(e));
    c.sim.motor.airJumpsLeft = 0;
    c.sim.hold('jump');
    c.run(0.1);
    expect(jumps).toHaveLength(0);
  });

  it('never uses or refills air jumps and air rolls', () => {
    const c = setup();
    c.fall();
    c.sim.motor.airJumpsLeft = 0;
    c.sim.motor.airRollsLeft = 0;
    c.oink();
    c.run(0.3);
    expect(c.sim.motor.airJumpsLeft).toBe(0);
    expect(c.sim.motor.airRollsLeft).toBe(0);
  });
});

describe('Big Oink: charges', () => {
  it('has three, runs out, then refills one at a time', () => {
    const c = setup();
    const oink = c.sim.fighter.abilityModules.find((m) => m.id === OINK_ID) as OinkAbility;
    c.fall();
    for (let i = 0; i < 4; i++) {
      c.oink();
      c.run(0.3);
    }
    expect(c.oinks).toHaveLength(3);
    expect(oink.charges).toBeLessThanOrEqual(1);
    let first = 0;
    let second = 0;
    let last = oink.charges;
    c.run(3, () => {
      if (oink.charges > last) {
        if (!first) first = c.sim.motor.simTime;
        else if (!second) second = c.sim.motor.simTime;
      }
      last = oink.charges;
    });
    expect(first).toBeGreaterThan(0);
    expect(second - first).toBeCloseTo(1.1, 1);
  });

  it('buffers a press made during the recovery', () => {
    const c = setup();
    c.fall();
    c.oink();
    c.run(0.15); // inside the 0.22 s recovery
    c.oink();
    c.run(0.2);
    expect(c.oinks).toHaveLength(2);
  });

});
