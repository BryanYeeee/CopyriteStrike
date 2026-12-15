import RAPIER from '@dimforge/rapier3d-compat';
import { Vector3 } from 'three';
import { beforeAll, describe, expect, it } from 'vitest';
import { createSim } from './testHarness';
import { overlayTuning } from './tuningOverlay';

beforeAll(async () => {
  await RAPIER.init();
});

function surfLike(sim: ReturnType<typeof createSim>, jumps: number) {
  return overlayTuning(sim.motor.baseTuning, {
    air: { maxAirJumps: () => jumps, gravity: () => 10 },
  });
}

describe('motor.useTuning', () => {
  it('makes the profile the active set, and null the base set again', () => {
    const sim = createSim();
    const set = surfLike(sim, 3);
    sim.motor.useTuning(set);
    expect(sim.motor.tuning).toBe(set);
    expect(sim.motor.tuning.air.gravity).toBe(10);
    sim.motor.useTuning(null);
    expect(sim.motor.tuning).toBe(sim.motor.baseTuning);
  });

  it('keeps the air jumps it has unless refilled', () => {
    const sim = createSim();
    sim.motor.airJumpsLeft = 0;
    sim.motor.useTuning(surfLike(sim, 3));
    expect(sim.motor.airJumpsLeft).toBe(0);
    sim.motor.useTuning(surfLike(sim, 3), { refill: true });
    expect(sim.motor.airJumpsLeft).toBe(3);
  });

  it('clamps air jumps to the new maximum when the profile ends', () => {
    const sim = createSim();
    sim.motor.useTuning(surfLike(sim, 3), { refill: true });
    sim.motor.useTuning(null);
    expect(sim.motor.airJumpsLeft).toBe(sim.motor.baseTuning.air.maxAirJumps);
  });

  it('changes the real physics: lighter gravity falls slower', () => {
    const fall = (profile: boolean) => {
      const sim = createSim();
      sim.motor.teleport(new Vector3(0, 30, 0));
      if (profile) sim.motor.useTuning(surfLike(sim, 1));
      sim.run(0.5);
      return -sim.motor.velocity.y;
    };
    expect(fall(true)).toBeLessThan(fall(false));
  });

  it('reset swaps back to the base set', () => {
    const sim = createSim();
    sim.motor.useTuning(surfLike(sim, 3), { refill: true });
    sim.fighter.respawn();
    expect(sim.motor.tuning).toBe(sim.motor.baseTuning);
    expect(sim.motor.airJumpsLeft).toBe(sim.motor.baseTuning.air.maxAirJumps);
  });
});
