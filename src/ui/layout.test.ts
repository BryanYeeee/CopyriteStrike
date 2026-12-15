import { describe, expect, it } from 'vitest';
import { hudScale } from './layout';

describe('hudScale', () => {
  it('follows the tighter side of the window', () => {
    expect(hudScale(1600, 900, 1)).toBe(1);
    expect(hudScale(1920, 1080, 1)).toBeCloseTo(1.2);
    expect(hudScale(1280, 1080, 1)).toBeCloseTo(0.8);
    expect(hudScale(1920, 720, 1)).toBeCloseTo(0.8);
  });

  it('applies the user scale and clamps the result', () => {
    expect(hudScale(1600, 900, 1.3)).toBeCloseTo(1.3);
    expect(hudScale(3840, 2160, 1)).toBe(1.4);
    expect(hudScale(640, 360, 1)).toBe(0.6);
  });
});
