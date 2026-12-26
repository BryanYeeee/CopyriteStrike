import { expect, it } from 'vitest';
import { cityLevel } from './landmarks';
import { Visits } from './visits';

it('keeps one skyline until detail is ready and avoids flicker at both cutoffs', () => {
  expect(cityLevel('skyline', 601, false)).toBe('skyline');
  expect(cityLevel('skyline', 590, false)).toBe('terraces');
  expect(cityLevel('terraces', 620, false)).toBe('terraces');
  expect(cityLevel('terraces', 635, false)).toBe('skyline');
  expect(cityLevel('terraces', 170, false)).toBe('terraces');
  expect(cityLevel('terraces', 170, true)).toBe('gate');
  expect(cityLevel('gate', 205, true)).toBe('gate');
  expect(cityLevel('gate', 211, true)).toBe('terraces');
  expect(cityLevel('gate', 120, false)).toBe('terraces');
});

it('remembers lighting the gate beacon after a round trip in this session', () => {
  const visits = new Visits();
  expect(visits.visit(496, 100, false)).toBe(false);
  expect(visits.visit(496, 100, true)).toBe(true);
  visits.visit(-500, 100, false);
  expect(visits.visit(450, 100, false)).toBe(true);
  expect(new Visits().visit(450, 100, false)).toBe(false);
});
