import { Vector3 } from 'three';
import { describe, expect, it } from 'vitest';
import { SIM_DT } from '../core/constants';
import { locomote, type LocoParams } from './locomotion';

const params: LocoParams = {
  maxSpeed: 9, accel: 70, noInputDecel: 50, reverseDecel: 50,
  turnGrip: 90, overspeedFriction: 2, reverseAngleDeg: 150,
};
const forward = new Vector3(0, 0, -1);
const speedOf = (v: Vector3) => Math.hypot(v.x, v.z);
const at = (degrees: number) => {
  const r = (degrees * Math.PI) / 180;
  return new Vector3(Math.sin(r), 0, -Math.cos(r));
};

function run(v: Vector3, wish: Vector3, mag: number, seconds: number, p = params) {
  for (let t = 0; t < seconds - 1e-9; t += SIM_DT) locomote(v, wish, mag, p, SIM_DT);
  return v;
}

describe('locomote', () => {
  it('reaches run speed in runSpeed / accel seconds', () => {
    let v = new Vector3();
    let ticks = 0;
    while (speedOf(v) < params.maxSpeed - 1e-6) {
      v = locomote(v, forward, 1, params, SIM_DT);
      ticks++;
    }
    expect(Math.abs(ticks * SIM_DT - 9 / 70)).toBeLessThanOrEqual(SIM_DT);
  });

  it('stops in under 0.2 s', () => {
    expect(speedOf(run(new Vector3(0, 0, -9), forward, 0, 0.2))).toBe(0);
  });

  it('never exceeds the larger of previous speed and target', () => {
    for (const speed of [0, 3, 9, 30]) {
      for (let angle = 0; angle <= 180; angle += 15) {
        for (const mag of [0, 0.5, 1]) {
          const v = at(0).multiplyScalar(speed);
          locomote(v, at(angle), mag, params, SIM_DT);
          expect(speedOf(v)).toBeLessThanOrEqual(Math.max(speed, params.maxSpeed * mag) + 1e-9);
        }
      }
    }
  });

  it('keeps speed through turns below 90°', () => {
    const p = { ...params, overspeedFriction: 0 };
    const v = run(new Vector3(0, 0, -16), at(80), 1, 0.5, p);
    expect(speedOf(v)).toBeCloseTo(16, 6);
    expect(v.x).toBeGreaterThan(15); // and it did turn
  });

  it('carves a limited arc at speed', () => {
    const v = locomote(new Vector3(0, 0, -16), at(90), 1, params, SIM_DT);
    const turned = Math.atan2(v.x, -v.z);
    expect(turned).toBeCloseTo((90 / 16) * SIM_DT, 6);
  });

  it('halves overspeed every ln2 / friction seconds', () => {
    const v = run(new Vector3(0, 0, -19), forward, 1, Math.LN2 / 2);
    expect(speedOf(v) - 9).toBeCloseTo(5, 0);
  });

  it('brakes through zero when reversing', () => {
    const v = run(new Vector3(0, 0, -9), at(180), 1, 0.5);
    expect(v.z).toBeGreaterThan(8);
  });
});
