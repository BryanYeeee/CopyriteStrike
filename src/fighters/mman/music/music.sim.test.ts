import RAPIER from '@dimforge/rapier3d-compat';
import { beforeAll, expect, it } from 'vitest';
import { TrainingDummy } from '../../../combat/dummy/TrainingDummy';
import { SIM_DT } from '../../../core/constants';
import { createSim } from '../../../movement/testHarness';
import { mman } from '../definition';

beforeAll(async () => { await RAPIER.init(); });

function setup(ahead: number) {
  const sim = createSim({ def: mman });
  sim.place(0, 0, 0);
  sim.look.pitch = 0;
  const { yaw } = sim.look;
  const at = sim.motor.position;
  const dummy = new TrainingDummy(sim.physics, sim.motor.baseTuning.collision, sim.combatTuning, sim.events, {
    position: [at.x - Math.sin(yaw) * ahead, at.y, at.z - Math.cos(yaw) * ahead], yawDeg: 0,
  });
  sim.combat.add(dummy);
  const run = (seconds: number) => sim.run(seconds, () => dummy.tick(SIM_DT));
  return { sim, dummy, run };
}

it('stuns and chips whoever is in the radius while 4 is held', () => {
  const { sim, dummy, run } = setup(7);
  sim.hold('ability.d4');
  run(1.5);
  expect(dummy.percent).toBeGreaterThanOrEqual(3);
  expect(sim.fighter.abilityStatus('d4')!.active).toBe(true);
  sim.release('ability.d4');
  run(0.05);
  expect(sim.fighter.abilityStatus('d4')!.cooldown).toBeGreaterThan(0.9);
});

it('leaves anyone outside the radius alone', () => {
  const { sim, dummy, run } = setup(12);
  sim.hold('ability.d4');
  run(1);
  expect(dummy.percent).toBe(0);
});

it('slows him while he plays, stops at the longest set, and blocks punching', () => {
  const { sim, run } = setup(30);
  sim.hold('ability.d4');
  sim.hold('move.forward');
  run(1);
  expect(Math.hypot(sim.motor.velocity.x, sim.motor.velocity.z)).toBeLessThan(3.5);
  sim.hold('ability.primary');
  run(0.3);
  expect(sim.fighter.abilityStatus('primary')!.active).toBe(false);
  sim.release('ability.primary');
  run(5.5);
  expect(sim.fighter.abilityStatus('d4')!.active).toBe(false);
  expect(Math.hypot(sim.motor.velocity.x, sim.motor.velocity.z)).toBeGreaterThan(5);
});
