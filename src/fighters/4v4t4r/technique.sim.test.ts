import RAPIER from '@dimforge/rapier3d-compat';
import { beforeAll, expect, it } from 'vitest';
import { createSim } from '../../movement/testHarness';
import { fourAvatar } from './definition';

beforeAll(async () => { await RAPIER.init(); });

it('deploys Glide and lights the jet on Space, spending no air jump', () => {
  const sim = createSim({ def: fourAvatar });
  sim.place(0, 30, 0);
  sim.hold('ability.d2');
  sim.step();
  expect(sim.motor.stateId).toBe('4v4t4r.glide');
  sim.release('ability.d2');
  sim.hold('jump');
  sim.run(0.3);
  expect(sim.motor.stateId).toBe('4v4t4r.jet');
  expect(sim.motor.airJumpsLeft).toBe(1);
  expect(sim.motor.velocity.y).toBeGreaterThan(0);
});

it('glides only in Air, and a switch folds the wing', () => {
  const sim = createSim({ def: fourAvatar });
  sim.place(0, 60, 0);
  const tap = (action: 'ability.d1' | 'ability.d2') => {
    sim.hold(action);
    sim.step();
    sim.release(action);
    sim.step();
  };
  tap('ability.d2');
  expect(sim.motor.stateId).toBe('4v4t4r.glide');
  tap('ability.d1');
  expect(sim.motor.stateId).toBe('air');
  tap('ability.d2');
  expect(sim.motor.stateId).toBe('air');
});

it('steers the glider and rider with movement input and camera turns while coasting', () => {
  const sim = createSim({ def: fourAvatar });
  sim.place(0, 30, 0);
  sim.hold('ability.d2', 'move.forward');
  sim.run(0.6);
  sim.releaseAll();
  sim.hold('move.right');
  sim.run(0.8);
  expect(sim.motor.velocity.x).toBeGreaterThan(10);
  expect(sim.motor.facingYaw).toBeCloseTo(-Math.PI / 2);
  sim.releaseAll();
  sim.look.yaw = Math.PI / 2;
  sim.run(0.4);
  expect(sim.motor.velocity.z).toBeLessThan(-8);
  expect(sim.motor.facingYaw).toBeCloseTo(0);
  expect(sim.motor.stateId).toBe('4v4t4r.glide');
});

it('keeps the wing open, builds speed during a dive and carries it through release', () => {
  const sim = createSim({ def: fourAvatar });
  sim.place(0, 80, 0);
  sim.hold('ability.d2', 'move.right');
  sim.run(1);
  const cruise = sim.motor.velocity.x;
  sim.hold('sprintDodge');
  sim.step();
  expect(sim.motor.velocity.y).toBeGreaterThan(-6);
  sim.run(0.8);
  expect(sim.motor.stateId).toBe('4v4t4r.glide');
  expect(sim.motor.velocity.y).toBeLessThan(-20);
  const diving = sim.motor.velocity.x;
  expect(diving).toBeGreaterThan(cruise + 4);
  sim.releaseAll();
  sim.run(0.45);
  expect(sim.motor.velocity.y).toBeCloseTo(-3);
  expect(sim.motor.velocity.x).toBeGreaterThan(diving);
  sim.look.pitch = 0.9;
  sim.run(0.35);
  expect(sim.motor.velocity.y).toBeGreaterThan(0);
  expect(sim.motor.stateId).toBe('4v4t4r.glide');
});

it('ignores inherited sprint, consumes short Shift taps and steers during dives', () => {
  const sim = createSim({ def: fourAvatar });
  sim.place(0, 60, 0);
  sim.hold('sprintDodge');
  sim.run(0.3);
  sim.hold('ability.d2');
  sim.run(0.5);
  expect(sim.motor.velocity.y).toBeCloseTo(-3);
  sim.releaseAll();
  sim.step();
  sim.hold('sprintDodge');
  sim.step();
  sim.releaseAll();
  sim.run(0.1);
  expect(sim.motor.stateId).toBe('4v4t4r.glide');
  expect(sim.motor.airRollsLeft).toBe(1);
  sim.hold('sprintDodge', 'move.right');
  sim.run(0.7);
  expect(sim.motor.velocity.x).toBeGreaterThan(10);
  sim.hold('ability.d2');
  sim.step();
  expect(sim.motor.stateId).toBe('air');
});
