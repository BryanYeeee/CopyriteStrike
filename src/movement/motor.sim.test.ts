import RAPIER from '@dimforge/rapier3d-compat';
import { beforeAll, describe, expect, it } from 'vitest';
import { spidass } from '../fighters/spidass/definition';
import { box, createSim, testLevel } from './testHarness';

beforeAll(async () => {
  await RAPIER.init();
});

describe('motor on the ground', () => {
  it('spawns, settles and stays grounded at rest', () => {
    const sim = createSim();
    sim.run(0.5);
    expect(sim.motor.stateId).toBe('ground');
    expect(sim.motor.position.y).toBeCloseTo(0, 1);
    expect(sim.speed()).toBe(0);
  });

  it('runs camera-relative at run speed, and stops quickly', () => {
    const sim = createSim();
    sim.place(0, 0, 0);
    sim.look.yaw = Math.PI / 2; // facing −X
    sim.hold('move.forward');
    sim.run(1);
    expect(sim.speed()).toBeCloseTo(9, 3);
    expect(sim.motor.position.x).toBeLessThan(-8);
    expect(Math.abs(sim.motor.position.z)).toBeLessThan(0.01);
    sim.releaseAll();
    sim.run(0.2);
    expect(sim.speed()).toBe(0);
  });

  it('steps up curbs without losing speed', () => {
    for (const height of [0.15, 0.3]) {
      const sim = createSim({ level: testLevel([box([0, height / 2, -15], [20, height, 16])]) });
      sim.place(0, 0, 0);
      sim.hold('move.forward');
      let slowest = Infinity;
      sim.run(0.3);
      sim.run(1, () => (slowest = Math.min(slowest, sim.speed())));
      expect(sim.motor.position.y).toBeCloseTo(height, 1);
      expect(slowest).toBeGreaterThan(8.5);
      expect(sim.motor.stateId).toBe('ground');
    }
  });

  it('is stopped by ledges above step height', () => {
    const sim = createSim({ level: testLevel([box([0, 0.4, -10], [20, 0.8, 6])]) });
    sim.place(0, 0, 0);
    sim.hold('move.forward');
    sim.run(2);
    expect(sim.motor.position.y).toBeLessThan(0.1);
    expect(sim.motor.position.z).toBeGreaterThan(-7);
  });

  it('scrapes along a wall without sticking or penetrating', () => {
    const sim = createSim({ level: testLevel([box([0, 3, -10], [200, 6, 2])]) });
    sim.place(0, 0, 0);
    sim.hold('move.forward', 'move.right');
    let deepest = 0;
    sim.run(2, () => (deepest = Math.min(deepest, sim.motor.position.z)));
    expect(deepest).toBeGreaterThan(-9 + spidass.body.radius - 0.02);
    // Only the tangential part of the 45° input is left, and it keeps moving.
    expect(sim.motor.velocity.x).toBeGreaterThan(5);
    expect(Math.abs(sim.motor.velocity.z)).toBeLessThan(0.5);
    expect(sim.motor.position.x).toBeGreaterThan(8);
  });

  it('respawns after falling out of the world', () => {
    const sim = createSim();
    sim.motor.teleport(sim.motor.position.clone().set(0, -40, 0));
    sim.step();
    expect(sim.motor.position.y).toBe(0);
  });
});
