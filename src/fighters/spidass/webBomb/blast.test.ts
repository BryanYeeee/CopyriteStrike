import { Vector3 } from 'three';
import { describe, expect, it } from 'vitest';
import { shardDirection } from './blast';

describe('web bomb shards', () => {
  it('throws shards the same way every time, upward and spread out', () => {
    const fan = () => Array.from({ length: 8 }, (_, i) => shardDirection(i, 8, new Vector3()));
    const shards = fan();
    expect(fan()).toEqual(shards);
    for (const s of shards) {
      expect(s.length()).toBeCloseTo(1);
      expect(s.y).toBeGreaterThan(Math.sin((15 * Math.PI) / 180));
      expect(s.y).toBeLessThan(Math.sin((60 * Math.PI) / 180));
    }
    expect(shards.some((s) => s.x > 0) && shards.some((s) => s.x < 0)).toBe(true);
    expect(shards.some((s) => s.z > 0) && shards.some((s) => s.z < 0)).toBe(true);
  });
});
