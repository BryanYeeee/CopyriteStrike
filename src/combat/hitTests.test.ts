import { Vector3 } from 'three';
import { describe, expect, it } from 'vitest';
import { angleToPoint, pointCapsuleDistance, rayCapsule } from './hitTests';

const v = (x: number, y: number, z: number) => new Vector3(x, y, z);
/** A standing capsule of radius 0.5 with its axis from y = 0.5 to y = 1.5. */
const A = v(0, 0.5, 0);
const B = v(0, 1.5, 0);
const cast = (origin: Vector3, dir: Vector3, max = 100) =>
  rayCapsule(origin, dir.normalize(), max, A, B, 0.5);

describe('ray against a capsule', () => {
  it('hits the side', () => {
    expect(cast(v(5, 1, 0), v(-1, 0, 0))).toBeCloseTo(4.5);
  });

  it('misses to one side, over the top, behind, and beyond its reach', () => {
    expect(cast(v(5, 1, 0.6), v(-1, 0, 0))).toBe(-1);
    expect(cast(v(5, 2.1, 0), v(-1, 0, 0))).toBe(-1);
    expect(cast(v(5, 1, 0), v(1, 0, 0))).toBe(-1);
    expect(cast(v(5, 1, 0), v(-1, 0, 0), 4)).toBe(-1);
  });

  it('hits the round end caps', () => {
    const offset = 0.3;
    const rise = Math.sqrt(0.25 - offset * offset);
    expect(cast(v(5, 1.5 + rise, 0), v(-1, 0, 0))).toBeCloseTo(5 - offset);
    expect(cast(v(5, 0.5 - rise, 0), v(-1, 0, 0))).toBeCloseTo(5 - offset);
  });

  it('handles a ray parallel to the axis', () => {
    expect(cast(v(0.3, 10, 0), v(0, -1, 0))).toBeCloseTo(10 - 1.5 - 0.4);
    expect(cast(v(0.6, 10, 0), v(0, -1, 0))).toBe(-1);
  });

  it('is zero when it starts inside', () => {
    expect(cast(v(0.2, 1, 0), v(1, 0, 0))).toBe(0);
  });
});

describe('points', () => {
  it('measures to the surface', () => {
    expect(pointCapsuleDistance(v(2, 1, 0), A, B, 0.5)).toBeCloseTo(1.5);
    expect(pointCapsuleDistance(v(0, 3, 0), A, B, 0.5)).toBeCloseTo(1);
    expect(pointCapsuleDistance(v(0, 1, 0), A, B, 0.5)).toBeLessThan(0);
  });

  it('measures the angle off an aim direction', () => {
    expect(angleToPoint(v(0, 0, 0), v(0, 0, -1), v(1, 0, -1))).toBeCloseTo(Math.PI / 4);
    expect(angleToPoint(v(0, 0, 0), v(0, 0, -1), v(0, 0, -9))).toBeCloseTo(0);
  });
});
