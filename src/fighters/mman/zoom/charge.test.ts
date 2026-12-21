import { expect, it } from 'vitest';
import { chargeAt, driftFor, endlagFor, hitstopFor, speedAt } from './charge';

it('matches the spec\'s example charges, with less and less gain', () => {
  const m = (t: number) => chargeAt(t, 1, 3);
  expect(m(0)).toBe(1);
  expect(m(3)).toBeCloseTo(1.7, 1);
  expect(m(10)).toBeCloseTo(2.5, 1);
  expect(m(30)).toBeCloseTo(3.4, 1);
  expect(m(120)).toBeCloseTo(4.7, 1);
  expect(m(600)).toBeCloseTo(6.3, 1);
});

it('speeds up toward the top and never past it', () => {
  expect(speedAt(0, 34, 70, 6)).toBe(34);
  expect(speedAt(6, 34, 70, 6)).toBeCloseTo(56.8, 1);
  expect(speedAt(600, 34, 70, 6)).toBeCloseTo(70);
});

it('caps the endlag, hitstop and drift', () => {
  expect(endlagFor(4, 0.3, 0.9)).toBeCloseTo(0.6);
  expect(endlagFor(100, 0.3, 0.9)).toBe(0.9);
  expect(hitstopFor(100, 0.05, 0.25)).toBe(0.25);
  expect(driftFor(34, 34, 0.12, 0.012, 0.8)).toBeCloseTo(0.12);
  expect(driftFor(70, 34, 0.12, 0.012, 0.8)).toBeCloseTo(0.552);
  expect(driftFor(200, 34, 0.12, 0.012, 0.8)).toBe(0.8);
});
