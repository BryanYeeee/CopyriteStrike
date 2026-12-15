import RAPIER from '@dimforge/rapier3d-compat';
import { beforeAll, describe, expect, it } from 'vitest';
import { TUNNEL } from '../world/levels/movementLab';
import { urbanSandbox } from '../world/levels/urbanSandbox';
import { box, createSim, testLevel, type SimOptions } from './testHarness';

beforeAll(async () => {
  await RAPIER.init();
});

/** Sprinting at full speed toward −Z. */
function sprinting(options?: SimOptions) {
  const sim = createSim(options);
  sim.place(0, 0, 0);
  sim.hold('move.forward', 'sprintDodge');
  sim.run(1);
  return sim;
}

describe('slide', () => {
  it('boosts on entry, slows by friction and ends without stopping dead', () => {
    const sim = sprinting();
    const { slideEntryBoost, slideBoostMaxSpeed, slideFriction } = sim.motor.tuning.slide;
    const before = sim.speed();
    const boosted = Math.max(before, Math.min(before + slideEntryBoost, slideBoostMaxSpeed));
    sim.hold('slide');
    sim.step();
    expect(sim.motor.stateId).toBe('slide');
    expect(sim.motor.profile).toBe('low');
    expect(sim.speed()).toBeCloseTo(boosted, 0);
    sim.releaseAll();
    sim.hold('slide');
    sim.run(0.5);
    expect(sim.speed()).toBeCloseTo(boosted - slideFriction * 0.5, 0);
    let exitSpeed = 0;
    sim.events.on('movement:slideEnded', ({ speed }) => (exitSpeed = speed));
    sim.run(1.5);
    expect(sim.motor.stateId).toBe('ground');
    expect(exitSpeed).toBeGreaterThan(5);
  });

  it('does not boost again within the cooldown', () => {
    const sim = sprinting();
    sim.hold('slide');
    sim.run(0.4);
    sim.release('slide');
    sim.run(0.05);
    const before = sim.speed();
    sim.hold('slide');
    sim.step();
    expect(sim.motor.stateId).toBe('slide');
    expect(sim.speed()).toBeLessThanOrEqual(before);
  });

  it('keeps momentum through a slide jump', () => {
    const sim = sprinting();
    sim.hold('slide');
    sim.run(0.1);
    const before = sim.speed();
    sim.hold('jump');
    sim.step();
    expect(sim.motor.stateId).toBe('air');
    expect(sim.speed()).toBeGreaterThan(before + 1);
    expect(sim.motor.velocity.y).toBeGreaterThan(11);
  });

  it('reads friction live during a slide', () => {
    const sim = sprinting();
    sim.hold('slide');
    sim.run(0.1);
    sim.store.set('spidass.slide', 'slideFriction', 0);
    const before = sim.speed();
    sim.run(0.3);
    expect(sim.speed()).toBeCloseTo(before, 6);
  });

  it('accelerates downhill', () => {
    const angle = 20;
    const rad = (angle * Math.PI) / 180;
    // Long ramp descending toward −Z from a high end at z = 0.
    const ramp = box(
      [0, 20 - Math.sin(rad) * 30 - 0.25, -Math.cos(rad) * 30],
      [10, 0.5, 60],
      [-angle, 0, 0],
    );
    const sim = createSim({ level: testLevel([ramp]) });
    sim.place(0, 20 - Math.tan(rad), -1);
    sim.hold('move.forward', 'sprintDodge');
    sim.run(0.4);
    sim.hold('slide');
    sim.step();
    const before = sim.speed();
    sim.run(0.8);
    expect(sim.motor.stateId).toBe('slide');
    // Most of the pull down the slope is there, on top of what friction takes.
    const { gravity } = sim.motor.tuning.air;
    const pull = gravity * Math.sin(rad) * Math.cos(rad);
    const { slideFriction } = sim.motor.tuning.slide;
    expect(sim.speed()).toBeGreaterThan(before + (pull * 0.7 - slideFriction) * 0.8);
  });

  describe('under the lab tunnel', () => {
    const start = TUNNEL.x[0] - 8;
    const z = (TUNNEL.z[0] + TUNNEL.z[1]) / 2;

    function approach() {
      const sim = createSim({ level: urbanSandbox() });
      sim.place(start, 0, z);
      sim.look.yaw = -Math.PI / 2; // facing +X
      sim.hold('move.forward', 'sprintDodge');
      sim.run(0.35);
      sim.hold('slide');
      return sim;
    }

    it('stays low while blocked and stands cleanly after', () => {
      const sim = approach();
      sim.run(0.1);
      sim.release('slide');
      let tallInside = false;
      let highest = 0;
      sim.run(3, () => {
        const { position, profile } = sim.motor;
        // Further on there is a building, which a sprint runs up.
        if (position.x < TUNNEL.x[1] + 1) highest = Math.max(highest, position.y);
        const inside = position.x > TUNNEL.x[0] && position.x < TUNNEL.x[1];
        if (inside && profile === 'standing') tallInside = true;
      });
      expect(tallInside).toBe(false);
      expect(highest).toBeLessThan(0.1);
      expect(sim.motor.position.x).toBeGreaterThan(TUNNEL.x[1] + 1);
      expect(sim.motor.profile).toBe('standing');
    });

    it('is never stuck when the slide dies inside', () => {
      const sim = approach();
      sim.store.set('spidass.slide', 'slideFriction', 30);
      sim.run(0.05);
      sim.release('move.forward', 'sprintDodge'); // nothing but the slide carries it in
      sim.run(1.5);
      sim.releaseAll();
      sim.run(0.5);
      expect(sim.motor.profile).toBe('low');
      expect(sim.motor.headBlocked).toBe(true);
      sim.hold('move.forward');
      sim.run(5);
      expect(sim.motor.position.x).toBeGreaterThan(TUNNEL.x[1]);
      expect(sim.motor.profile).toBe('standing');
    });
  });
});
