import RAPIER from '@dimforge/rapier3d-compat';
import { Vector3 } from 'three';
import { beforeAll, expect, it } from 'vitest';
import { box, createSim, testLevel } from '../../movement/testHarness';
import { listFighters } from '../registry';

beforeAll(async () => { await RAPIER.init(); });

function setup(level = testLevel()) {
  const def = listFighters().find((f) => f.displayName === 'M-Man');
  if (!def) throw new Error('M-Man missing from fighter select');
  const sim = createSim({ def, level });
  sim.place(0, 0, 0);
  return sim;
}

it('keeps a short tap as an ordinary jump, with no air jump after it', () => {
  const sim = setup();
  sim.hold('jump');
  sim.run(0.1);
  expect(sim.motor.velocity.y).toBeGreaterThan(0);
  sim.release('jump');
  sim.run(0.1);
  const falling = sim.motor.velocity.y;
  sim.hold('jump');
  sim.step();
  expect(sim.motor.velocity.y).toBeLessThan(falling);
  sim.release('jump');
  sim.run(1.5, () => expect(sim.motor.stateId).not.toBe('mman.flight'));
  expect(sim.motor.stateId).toBe('ground');
});

it('takes off on a hold, follows yaw and pitch, then coasts under gravity on release', () => {
  const sim = setup();
  sim.hold('jump');
  sim.look.pitch = Math.PI / 6;
  sim.run(0.7);
  expect(sim.motor.stateId).toBe('mman.flight');
  expect(sim.motor.velocity.clone().normalize().y).toBeCloseTo(0.5);
  expect(sim.motor.velocity.z).toBeLessThan(0);
  sim.look.yaw = Math.PI / 2;
  sim.look.pitch = -Math.PI / 6;
  sim.run(0.55);
  expect(sim.motor.velocity.clone().normalize().x).toBeCloseTo(-Math.sqrt(0.75));
  expect(sim.motor.velocity.clone().normalize().y).toBeCloseTo(-0.5);
  const before = sim.motor.velocity.clone();
  sim.release('jump');
  sim.run(0.1);
  expect(sim.motor.stateId).toBe('air');
  expect(sim.motor.velocity.y).toBeLessThan(before.y);
  expect(sim.motor.velocity.x).toBeLessThan(0);
});

it('can start midair, stops at walls and lands on release without a buffered jump', () => {
  const sim = setup(testLevel([box([0, 5, -8], [20, 10, 1])]));
  sim.place(0, 4, 0);
  sim.hold('jump');
  sim.run(0.8);
  expect(sim.motor.stateId).toBe('mman.flight');
  expect(sim.motor.position.z).toBeGreaterThan(-7.5);
  expect(sim.motor.wall.touching).toBe(true);
  sim.look.pitch = -1;
  sim.run(0.5);
  sim.release('jump');
  sim.run(0.1);
  expect(sim.motor.stateId).toBe('ground');
});

it('respects knockback and resets the hold on respawn', () => {
  const sim = setup();
  sim.hold('jump');
  sim.run(0.5);
  sim.fighter.launch(new Vector3(4, 3, 0), 0.4, 0);
  sim.run(0.2);
  expect(sim.motor.stateId).toBe('combat.launch');
  sim.fighter.respawn();
  sim.step();
  expect(sim.motor.stateId).not.toBe('mman.flight');
});

it('runs and sprints at his ground speeds', () => {
  const sim = setup();
  sim.hold('move.forward');
  sim.run(1);
  expect(sim.speed()).toBeCloseTo(8, 1);
  sim.hold('sprintDodge');
  sim.run(1.5);
  expect(sim.speed()).toBeCloseTo(11, 1);
});

it('flies casually and boosts a little while Shift is held', () => {
  const sim = setup();
  sim.place(0, 4, 0);
  sim.hold('jump');
  sim.run(1.2);
  expect(sim.motor.velocity.length()).toBeCloseTo(16, 1);
  sim.hold('sprintDodge');
  sim.run(1);
  expect(sim.motor.velocity.length()).toBeCloseTo(19, 1);
});

it('keeps facing the camera while he strafes and backs away, and holds it standing', () => {
  const sim = setup();
  for (const move of ['move.right', 'move.back'] as const) {
    sim.hold(move);
    sim.run(0.5);
    expect(sim.motor.facingYaw).toBeCloseTo(0);
    sim.releaseAll();
    sim.run(0.5);
  }
  sim.look.yaw = 1;
  sim.run(0.3);
  expect(sim.motor.facingYaw).toBeCloseTo(0);
});
