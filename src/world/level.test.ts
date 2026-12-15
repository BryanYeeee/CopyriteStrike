import { describe, expect, it } from 'vitest';
import { urbanSandbox } from './levels/urbanSandbox';
import type { Solid, Vec3 } from './levelTypes';

const level = urbanSandbox();

function inside(point: Vec3, solid: Solid): boolean {
  return point.every((v, i) => Math.abs(v - solid.center[i]!) < solid.size[i]! / 2);
}

describe('urban sandbox', () => {
  it('generates about 170 anchors', () => {
    expect(level.anchors.length).toBeGreaterThanOrEqual(160);
    expect(level.anchors.length).toBeLessThanOrEqual(185);
  });

  it('keeps every anchor outside every building', () => {
    const buildings = level.solids.filter((s) => s.batch === 'buildings');
    const buried = level.anchors.filter((a) => buildings.some((s) => inside(a, s)));
    expect(buried).toEqual([]);
  });

  it('has an anchor within reach of the whole avenue', () => {
    for (let x = -100; x <= 100; x += 5) {
      const nearest = Math.min(...level.anchors.map((a) => Math.hypot(a[0] - x, a[1] - 1.35, a[2])));
      expect(nearest, `x = ${x}`).toBeLessThan(55);
    }
  });
});
