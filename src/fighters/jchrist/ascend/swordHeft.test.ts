import { describe, expect, it } from 'vitest';
import { heavyPhase, heft } from './swordHeft';

describe('heavy stroke clock', () => {
  it('keeps contact at 0.5 and the end at 1, and never runs backward', () => {
    for (const stroke of [1, 2, 3]) {
      expect(heavyPhase(stroke, 0)).toBe(0);
      expect(heavyPhase(stroke, 0.5)).toBeCloseTo(0.5);
      expect(heavyPhase(stroke, 1)).toBeCloseTo(1);
      let last = -1;
      for (let p = 0; p <= 1; p += 0.01) {
        const q = heavyPhase(stroke, p);
        expect(q).toBeGreaterThanOrEqual(last);
        last = q;
      }
    }
  });

  it('is slow into the cut and hangs at contact, most on the slam', () => {
    expect(heavyPhase(3, 0.25)).toBeLessThan(0.25 * 0.6);
    expect(heavyPhase(3, 0.6) - heavyPhase(3, 0.5)).toBeLessThan(0.05);
    expect(heavyPhase(3, 0.35)).toBeLessThan(heavyPhase(1, 0.35));
  });
});

describe('heft', () => {
  const h = { pitch: 0, drop: 0, bend: 0 };
  it('coils back before contact and crashes forward and down after it, deepest on the slam', () => {
    expect(heft(h, 3, 0.3, 0).pitch).toBeGreaterThan(0.1);
    const slam = { ...heft(h, 3, 0.55, 0) };
    expect(slam.pitch).toBeLessThan(-0.5);
    expect(slam.drop).toBeGreaterThan(0.3);
    expect(heft(h, 1, 0.55, 0).drop).toBeLessThan(slam.drop);
  });

  it('drags back out slowly', () => {
    expect(Math.abs(heft(h, 3, 1, 0.5).pitch)).toBeGreaterThan(0.2);
    expect(heft(h, 3, 1, 1).pitch).toBeCloseTo(0);
  });
});
