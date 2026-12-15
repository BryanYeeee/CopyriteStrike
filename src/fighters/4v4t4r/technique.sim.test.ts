import RAPIER from '@dimforge/rapier3d-compat';
import { beforeAll, expect, it } from 'vitest';
import { createSim } from '../../movement/testHarness';
import { fourAvatar } from './definition';

beforeAll(async () => { await RAPIER.init(); });

it('deploys Glide and hands its buffered double jump back to the motor', () => {
  const sim = createSim({ def: fourAvatar });
  sim.place(0, 8, 0);
  sim.hold('ability.d1');
  sim.step();
  expect(sim.motor.stateId).toBe('4v4t4r.glide');
  sim.release('ability.d1');
  sim.hold('jump');
  sim.run(0.05);
  expect(sim.motor.stateId).toBe('air');
  expect(sim.motor.airJumpsLeft).toBe(0);
  expect(sim.motor.velocity.y).toBeGreaterThan(0);
});

it('fires lightning after toggling technique in Fire', () => {
  const sim = createSim({ def: fourAvatar });
  sim.hold('ability.d4');
  sim.step();
  sim.release('ability.d4');
  sim.hold('ability.d1', 'ability.primary');
  sim.step();
  sim.release('ability.d1', 'ability.primary');
  sim.step();
  expect(sim.projectiles.all.find((p) => p.alive)?.kind.id).toBe('4v4t4r.lightning');
});
