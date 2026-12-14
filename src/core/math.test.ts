import { describe, expect, it } from 'vitest';
import { angleDelta, damp, moveToward, wrapAngle } from './math';

describe('math', () => {
  it('moveToward never overshoots', () => {
    expect(moveToward(0, 10, 3)).toBe(3);
    expect(moveToward(9, 10, 3)).toBe(10);
    expect(moveToward(0, -10, 3)).toBe(-3);
  });

  it('damp is frame-rate independent', () => {
    const oneStep = damp(0, 1, 8, 0.1);
    const twoSteps = damp(damp(0, 1, 8, 0.05), 1, 8, 0.05);
    expect(twoSteps).toBeCloseTo(oneStep, 10);
  });

  it('wraps angles and takes the short way round', () => {
    expect(wrapAngle(3 * Math.PI)).toBeCloseTo(Math.PI, 10);
    expect(wrapAngle(-Math.PI)).toBeCloseTo(Math.PI, 10);
    expect(angleDelta(3, -3)).toBeCloseTo(2 * Math.PI - 6, 10);
  });
});
