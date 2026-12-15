import RAPIER from '@dimforge/rapier3d-compat';
import { beforeAll, describe, expect, it } from 'vitest';
import { SIM_DT } from '../core/constants';
import { spidass } from '../fighters/spidass/definition';
import { box, createSim, testLevel } from './testHarness';

beforeAll(async () => {
  await RAPIER.init();
});

/** Seconds until `done` is true. */
function timeUntil(sim: ReturnType<typeof createSim>, done: () => boolean): number {
  let ticks = 0;
  while (!done() && ticks < 600) {
    sim.step();
    ticks++;
  }
  return ticks * SIM_DT;
}

describe('sprinting', () => {
  it('reaches run speed at once, then builds to sprint speed', () => {
    const sim = createSim();
    sim.place(0, 0, 0);
    sim.hold('move.forward', 'sprintDodge');
    const { runSpeed, sprintSpeed, groundAccel, sprintAccel } = sim.motor.tuning.ground;
    expect(timeUntil(sim, () => sim.speed() >= runSpeed - 1e-6)).toBeCloseTo(runSpeed / groundAccel, 1);
    // Then the rest at the slower sprint acceleration.
    const build = (sprintSpeed - runSpeed) / sprintAccel;
    expect(timeUntil(sim, () => sim.speed() >= sprintSpeed - 1e-6)).toBeCloseTo(build, 1);
  });

  it('stops from a sprint in speed / braking seconds or less', () => {
    const sim = createSim();
    sim.place(0, 0, 0);
    sim.hold('move.forward', 'sprintDodge');
    sim.run(1);
    sim.releaseAll();
    const { sprintSpeed, groundDecel } = sim.motor.tuning.ground;
    expect(timeUntil(sim, () => sim.speed() === 0)).toBeLessThanOrEqual(sprintSpeed / groundDecel + SIM_DT);
  });

  it('carves through a turn without losing speed', () => {
    const sim = createSim();
    sim.place(0, 0, 0);
    sim.hold('move.forward', 'sprintDodge');
    sim.run(1.2);
    sim.look.yaw = Math.PI / 2;
    let slowest = Infinity;
    sim.run(0.5, () => (slowest = Math.min(slowest, sim.speed())));
    expect(slowest).toBeCloseTo(sim.motor.tuning.ground.sprintSpeed, 3);
    expect(sim.motor.velocity.x).toBeLessThan(-15);
  });
});

describe('collision at speed', () => {
  it('never penetrates a wall at 45 m/s and keeps the tangential speed', () => {
    const sim = createSim({ level: testLevel([box([0, 3, -10], [400, 6, 1])]) });
    const wallFace = -9.5;
    // Airborne, so nothing but air friction acts along the wall.
    sim.motor.teleport(sim.motor.position.clone().set(0, 2, -6));
    sim.motor.velocity.set(20, 0, -40.3);
    let deepest = 0;
    sim.run(0.3, () => (deepest = Math.min(deepest, sim.motor.position.z)));
    expect(deepest).toBeGreaterThan(wallFace + spidass.body.radius - 0.02);
    expect(Math.abs(sim.motor.velocity.z)).toBeLessThan(0.5);
    expect(sim.motor.velocity.x).toBeGreaterThan(16.5);
  });
});

describe('slopes and ramps', () => {
  // A 20° ramp rising toward −Z, its low end buried just below the floor.
  const angle = 20;
  const rad = (angle * Math.PI) / 180;
  const ramp = box(
    [0, (Math.sin(rad) * 10) / 2 - 0.25, -5 - (Math.cos(rad) * 10) / 2],
    [8, 0.5, 10],
    [angle, 0, 0],
  );

  it('runs up a ramp grounded, then launches off the top', () => {
    const sim = createSim({ level: testLevel([ramp]) });
    sim.place(0, 0, 0);
    sim.hold('move.forward', 'sprintDodge');
    let slope = 0;
    let launchVy = 0;
    let peak = 0;
    sim.run(2, () => {
      const m = sim.motor;
      if (m.stateId === 'ground') slope = Math.max(slope, m.ground.slopeDeg);
      else launchVy = Math.max(launchVy, m.velocity.y);
      peak = Math.max(peak, m.position.y);
    });
    expect(slope).toBeCloseTo(angle, 0);
    expect(launchVy).toBeGreaterThan(3);
    expect(peak).toBeGreaterThan(Math.sin(rad) * 10);
  });

  it('stays glued running down a ramp', () => {
    const sim = createSim({ level: testLevel([ramp]) });
    sim.place(0, Math.sin(rad) * 10 - 0.2, -13.5);
    sim.look.yaw = Math.PI;
    sim.hold('move.forward');
    let airTicks = 0;
    sim.run(1, () => {
      if (sim.motor.stateId === 'air') airTicks++;
    });
    expect(sim.motor.position.y).toBeLessThan(0.5);
    expect(airTicks).toBeLessThanOrEqual(2);
  });
});

describe('crouching', () => {
  // A ceiling 1.2 m up, over z < −3.
  const roof = box([0, 1.45, -9], [10, 0.5, 12]);

  it('stays low under a ceiling and stands once clear', () => {
    const sim = createSim({ level: testLevel([roof]) });
    sim.place(0, 0, 0);
    sim.hold('move.forward', 'slide');
    sim.run(1.6); // walking pace: too slow to slide
    expect(sim.motor.profile).toBe('low');
    sim.release('slide');
    sim.run(0.1);
    expect(sim.motor.headBlocked).toBe(true);
    expect(sim.motor.profile).toBe('low');
    expect(sim.speed()).toBeLessThanOrEqual(3.5 + 1e-6 + (9 - 3.5));
    sim.run(3);
    expect(sim.motor.position.z).toBeLessThan(-16);
    expect(sim.motor.profile).toBe('standing');
    expect(sim.motor.headBlocked).toBe(false);
  });

  it('cannot jump while blocked', () => {
    const sim = createSim({ level: testLevel([roof]) });
    sim.place(0, 0, 0);
    sim.hold('move.forward', 'slide');
    sim.run(1.6);
    sim.release('slide', 'move.forward');
    sim.hold('jump');
    sim.run(0.2);
    expect(sim.motor.position.y).toBeLessThan(0.05);
  });
});
