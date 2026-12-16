import { describe, expect, it } from 'vitest';
import { fountainOffset, fountainTime } from './cryMath';

describe('fountainOffset', () => {
  it('is deterministic and stays inside the radius', () => {
    const a = { x: 0, z: 0 };
    const b = { x: 0, z: 0 };
    for (let i = 0; i < 10; i++) {
      fountainOffset(i, 10, 5, a);
      fountainOffset(i, 10, 5, b);
      expect(a).toEqual(b);
      expect(Math.hypot(a.x, a.z)).toBeLessThanOrEqual(5);
    }
  });

  it('spreads outward with the index (sunflower)', () => {
    const o = { x: 0, z: 0 };
    const r = (i: number) => Math.hypot(fountainOffset(i, 10, 5, o).x, o.z);
    expect(r(9)).toBeGreaterThan(r(0));
  });
});

describe('fountainTime', () => {
  it('spaces patches evenly inside the cast', () => {
    expect(fountainTime(0, 9, 1)).toBeCloseTo(0.1);
    expect(fountainTime(8, 9, 1)).toBeCloseTo(0.9);
  });
});
