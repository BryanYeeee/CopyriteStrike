import RAPIER from '@dimforge/rapier3d-compat';
import { beforeAll, expect, it } from 'vitest';
import { createSim } from '../../../movement/testHarness';
import type { ActionId } from '../../../input/actions';
import { mman } from '../definition';
import { dodgeDirection } from './direction';

beforeAll(async () => { await RAPIER.init(); });

const YAW = 0.8;

function setup(y = 0) {
  const sim = createSim({ def: mman });
  sim.place(0, 0, 0);
  if (y > 0) sim.motor.teleport(sim.motor.position.clone().setY(y));
  return sim;
}
type Sim = ReturnType<typeof setup>;

function tapDodge(sim: Sim) {
  sim.hold('sprintDodge');
  sim.step();
  sim.release('sprintDodge');
  sim.step();
}

/** The velocity along the camera's forward and right. */
function relative(sim: Sim) {
  const { x, z } = sim.motor.velocity;
  const { yaw } = sim.look;
  return {
    ahead: -x * Math.sin(yaw) - z * Math.cos(yaw),
    right: x * Math.cos(yaw) - z * Math.sin(yaw),
  };
}

it('reads the direction against the camera', () => {
  const none = { back: false, left: false, right: false };
  expect(dodgeDirection(0, 0, 0, YAW, none)).toBe('forward');
  expect(dodgeDirection(-Math.sin(YAW), -Math.cos(YAW), 1, YAW, none)).toBe('forward');
  expect(dodgeDirection(Math.sin(YAW), Math.cos(YAW), 1, YAW, none)).toBe('back');
  expect(dodgeDirection(Math.cos(YAW), -Math.sin(YAW), 1, YAW, none)).toBe('right');
  expect(dodgeDirection(-Math.cos(YAW), Math.sin(YAW), 1, YAW, none)).toBe('left');
});

it.each([
  ['move.forward', 'forward', 13, 0],
  ['move.right', 'slipRight', 0, 14],
  ['move.left', 'slipLeft', 0, -14],
] as [ActionId, string, number, number][])('%s + tap dodges %s, facing unchanged', (key, way, ahead, right) => {
  const sim = setup();
  sim.look.yaw = YAW;
  sim.hold(key);
  sim.run(0.4);
  const facing = sim.motor.facingYaw;
  tapDodge(sim);
  expect(sim.motor.stateId).toBe('mman.dodge');
  expect(sim.motor.snapshot.pose).toBe(`mman.dodge.${way}`);
  expect(relative(sim).ahead).toBeCloseTo(ahead, 0);
  expect(relative(sim).right).toBeCloseTo(right, 0);
  sim.run(0.5, () => expect(sim.motor.facingYaw).toBeCloseTo(facing, 1));
  expect(sim.motor.stateId).toBe('ground');
});

it.each([
  ['move.back', 'back'], ['move.left', 'slipLeft'], ['move.right', 'slipRight'],
] as [ActionId, string][])('with W held, %s still dodges %s', (key, way) => {
  const sim = setup();
  sim.hold('move.forward');
  sim.run(0.4);
  sim.hold(key);
  tapDodge(sim);
  expect(sim.motor.snapshot.pose).toBe(`mman.dodge.${way}`);
});

it('barrel rolls only out of flight', () => {
  const sim = setup(10);
  sim.hold('jump');
  sim.run(0.5);
  sim.hold('move.left');
  tapDodge(sim);
  expect(sim.motor.snapshot.pose).toBe('mman.dodge.left.fly');
  const y = sim.motor.position.y;
  expect(relative(sim).ahead).toBeGreaterThan(20);
  sim.run(0.15, () => expect(sim.motor.position.y).toBeCloseTo(y, 3));
});

it('brakes on a back roll: forward speed gone at once, then the X held, no gravity in the air', () => {
  const sim = setup(20);
  sim.hold('move.forward');
  sim.run(0.3);
  sim.release('move.forward');
  sim.hold('move.back');
  tapDodge(sim);
  expect(relative(sim).ahead).toBeLessThanOrEqual(0);
  expect(sim.motor.velocity.y).toBe(0);
  const y = sim.motor.position.y;
  sim.run(0.36);
  expect(sim.motor.snapshot.pose).toBe('mman.dodge.brake');
  expect(sim.motor.position.y).toBeCloseTo(y, 2);
  sim.run(0.3);
  expect(sim.motor.stateId).toBe('air');
});

it('goes back to flying if Space is still held, and can dodge again soon', () => {
  const sim = setup(10);
  sim.hold('jump');
  sim.run(0.5);
  expect(sim.motor.stateId).toBe('mman.flight');
  tapDodge(sim);
  expect(sim.motor.stateId).toBe('mman.dodge');
  sim.run(0.4);
  expect(sim.motor.stateId).toBe('mman.flight');
  sim.run(0.15);
  tapDodge(sim);
  expect(sim.motor.stateId).toBe('mman.dodge');
});

it('keeps the low profile on a front roll along the ground', () => {
  const sim = setup();
  tapDodge(sim);
  expect(sim.motor.snapshot.profile).toBe('low');
  sim.run(0.6);
  expect(sim.motor.snapshot.profile).toBe('standing');
});
