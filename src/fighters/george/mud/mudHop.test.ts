import { Vector3 } from 'three';
import { describe, expect, it } from 'vitest';
import { flexedRemaining, leadVelocity, turnToward } from './mudHop';

describe('leadVelocity', () => {
  it('lands on the point after the flight time', () => {
    const delta = new Vector3(3, -0.9, -13);
    const g = 24;
    const tf = 0.44;
    const v = leadVelocity(delta, tf, g, new Vector3());
    const landed = new Vector3(v.x * tf, v.y * tf - 0.5 * g * tf * tf, v.z * tf);
    expect(landed.distanceTo(delta)).toBeLessThan(1e-9);
  });
});

describe('flexedRemaining', () => {
  it('is the travel time when it is within the flex', () => {
    expect(flexedRemaining(5, 20, 0.25, 0.4)).toBeCloseTo(0.25);
    expect(flexedRemaining(5.5, 20, 0.25, 0.4)).toBeCloseTo(0.275);
  });

  it('clamps to the flex either side of the nominal time', () => {
    expect(flexedRemaining(20, 20, 0.25, 0.4)).toBeCloseTo(0.35); // too far: stretched by 40 %
    expect(flexedRemaining(1, 20, 0.25, 0.4)).toBeCloseTo(0.15); // too near: shortened
  });
});

describe('turnToward', () => {
  it('turns by at most the limit', () => {
    const out = new Vector3();
    turnToward(0, -1, 1, 0, Math.PI / 6, out);
    expect(Math.atan2(out.x, -out.z)).toBeCloseTo(Math.PI / 6);
    expect(Math.hypot(out.x, out.z)).toBeCloseTo(1);
  });

  it('reaches the target when it is within the limit', () => {
    const out = new Vector3();
    turnToward(0, -1, 0.1, -Math.sqrt(1 - 0.01), 1, out);
    expect(out.x).toBeCloseTo(0.1);
  });
});
