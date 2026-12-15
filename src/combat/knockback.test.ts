import { Vector3 } from 'three';
import { describe, expect, it } from 'vitest';
import { launchSpeed, launchVelocity } from './knockback';
import type { HitSpec } from './types';

const hit: HitSpec = { damage: 12, baseKnockback: 9, knockbackGrowth: 20, launchAngle: 35 };

describe('knockback', () => {
  it('launches faster with more percent and more damage, slower with more weight', () => {
    expect(launchSpeed(hit, 100, 100, 1)).toBeGreaterThan(launchSpeed(hit, 20, 100, 1));
    expect(launchSpeed({ ...hit, damage: 20 }, 50, 100, 1))
      .toBeGreaterThan(launchSpeed(hit, 50, 100, 1));
    expect(launchSpeed(hit, 50, 150, 1)).toBeLessThan(launchSpeed(hit, 50, 100, 1));
  });

  it('is the base speed, weighted and scaled, without growth', () => {
    const flat = { ...hit, knockbackGrowth: 0 };
    expect(launchSpeed(flat, 250, 140, 1.5)).toBeCloseTo(9 * (200 / 240) * 1.5);
  });

  it('matches the reference drop kick', () => {
    expect(launchSpeed(hit, 12, 100, 1)).toBeCloseTo(12, 0);
    expect(launchSpeed(hit, 112, 100, 1)).toBeCloseTo(33, 0);
    expect(launchSpeed(hit, 212, 100, 1)).toBeCloseTo(55, 0);
  });

  it('is replaced by a fixed launch', () => {
    expect(launchSpeed({ ...hit, fixedLaunch: 17 }, 500, 60, 3)).toBe(17);
  });

  it('points along the direction at the launch angle, straight up at 90°', () => {
    const v = launchVelocity(0, -1, 30, 10, new Vector3());
    expect(v.z).toBeCloseTo(-10 * Math.cos(Math.PI / 6));
    expect(v.y).toBeCloseTo(5);
    launchVelocity(1, 0, 90, 10, v);
    expect(v.x).toBeCloseTo(0);
    expect(v.y).toBeCloseTo(10);
  });
});
