import { Vector3 } from 'three';
import { describe, expect, it } from 'vitest';
import { clampedForward, jetSpeed, steerToward } from './dashMath';

const DEG = Math.PI / 180;
const fwd = (pitchDeg: number) =>
  new Vector3(0, Math.sin(pitchDeg * DEG), -Math.cos(pitchDeg * DEG));

describe('clampedForward', () => {
  it('clamps the pitch at both ends and leaves the middle alone', () => {
    const out = new Vector3();
    expect(Math.asin(clampedForward(fwd(80), -15 * DEG, 35 * DEG, out).y) / DEG).toBeCloseTo(35);
    expect(Math.asin(clampedForward(fwd(-60), -15 * DEG, 35 * DEG, out).y) / DEG).toBeCloseTo(-15);
    expect(Math.asin(clampedForward(fwd(10), -15 * DEG, 35 * DEG, out).y) / DEG).toBeCloseTo(10);
    expect(out.length()).toBeCloseTo(1);
  });
});

describe('steerToward', () => {
  it('turns by at most the limit and stays a unit vector', () => {
    const dir = new Vector3(0, 0, -1);
    steerToward(dir, new Vector3(1, 0, 0), 30 * DEG);
    expect(Math.acos(dir.dot(new Vector3(0, 0, -1))) / DEG).toBeCloseTo(30);
    expect(dir.length()).toBeCloseTo(1);
  });

  it('arrives when the target is within the limit', () => {
    const dir = new Vector3(0, 0, -1);
    const target = new Vector3(0.1, 0, -1).normalize();
    steerToward(dir, target, 30 * DEG);
    expect(dir.distanceTo(target)).toBeLessThan(1e-9);
  });
});

describe('jetSpeed', () => {
  it('eases linearly from start to end', () => {
    expect(jetSpeed(32, 26, 0, 0.45)).toBe(32);
    expect(jetSpeed(32, 26, 0.225, 0.45)).toBeCloseTo(29);
    expect(jetSpeed(32, 26, 1, 0.45)).toBe(26);
  });
});
