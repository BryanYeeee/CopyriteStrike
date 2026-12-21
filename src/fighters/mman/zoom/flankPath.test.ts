import { Vector3 } from 'three';
import { expect, it } from 'vitest';
import { flankNormal, flankOffset } from './flankPath';

it.each([
  ['level', new Vector3(0, 0, -1)],
  ['from below', new Vector3(0, 1, -1).normalize()],
  ['straight down', new Vector3(0, -1, 0)],
])('%s: goes from his side to the gap past the target, round one side', (_name, d) => {
  const n = flankNormal(d, 0, new Vector3());
  expect(n.dot(d)).toBeCloseTo(0);
  expect(n.length()).toBeCloseTo(1);
  const at = (t: number) => flankOffset(d, n, 8, 2.2, t, new Vector3());
  expect(at(0).distanceTo(d.clone().multiplyScalar(-8))).toBeLessThan(1e-6);
  expect(at(1).distanceTo(d.clone().multiplyScalar(2.2))).toBeLessThan(1e-6);
  expect(at(0.5).dot(n)).toBeGreaterThan(2);
});

it('leans to the camera\'s right when he comes from above', () => {
  const n = flankNormal(new Vector3(0, -1, 0), 0, new Vector3());
  expect(n.x).toBeCloseTo(1);
});
