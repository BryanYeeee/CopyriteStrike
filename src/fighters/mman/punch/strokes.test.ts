import { expect, it } from 'vitest';
import { extension, STROKES } from './strokes';

it.each(STROKES)('$label drives monotonically to full reach on contact', ({ windup, strike, recovery }) => {
  const at = (time: number) => extension(time, windup, strike, recovery);
  expect(at(windup)).toBeLessThan(0);
  let last = at(windup);
  for (let i = 1; i <= 20; i++) {
    const next = at(windup + (strike * i) / 20);
    expect(next).toBeGreaterThan(last);
    last = next;
  }
  expect(last).toBeCloseTo(1, 6);
  expect(at(windup + strike + recovery)).toBeCloseTo(0, 6);
});
