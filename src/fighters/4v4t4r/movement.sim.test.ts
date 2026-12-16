import RAPIER from '@dimforge/rapier3d-compat';
import { beforeAll, expect, it } from 'vitest';
import { createSim } from '../../movement/testHarness';
import { findFighter } from '../registry';

beforeAll(async () => { await RAPIER.init(); });

it('cycles all four live profiles without refilling movement budgets', () => {
  const def = findFighter('4v4t4r');
  expect(def.displayName).toBe('4V4T4R');
  const sim = createSim({ def });
  sim.step();
  const swap = () => {
    sim.hold('ability.d4');
    sim.step();
    sim.release('ability.d4');
    sim.step();
  };
  expect(sim.motor.tuning.ground.runSpeed).toBeCloseTo(9.2);
  sim.motor.airJumpsLeft = sim.motor.airRollsLeft = 0;
  swap();
  expect(sim.motor.tuning.ground.sprintSpeed).toBeCloseTo(22.4);
  expect(sim.motor.airJumpsLeft).toBe(0);
  expect(sim.motor.airRollsLeft).toBe(0);
  const fire = sim.motor.tuning.air.jumpVelocity;
  swap();
  expect(sim.motor.tuning.ground.runSpeed).toBe(8);
  const waterFriction = sim.motor.tuning.slide.slideFriction;
  swap();
  expect(sim.motor.tuning.ground.runSpeed).toBeCloseTo(6.8);
  expect(sim.motor.tuning.slide.slideFriction).toBeGreaterThan(waterFriction);
  swap();
  expect(sim.motor.tuning.air.jumpVelocity).toBeLessThan(fire);
});
