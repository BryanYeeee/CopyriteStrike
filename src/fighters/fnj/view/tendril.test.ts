import { Vector3 } from 'three';
import { expect, it } from 'vitest';
import { Tendril } from './Tendril';

it('runs from its start to its end, tapering, and rewrites the same buffers', () => {
  const tendril = new Tendril(0xffffff);
  const { geometry } = tendril.mesh;
  const position = geometry.getAttribute('position'), normal = geometry.getAttribute('normal');
  const array = position.array;
  const centre = (ring: number, out = new Vector3()) => {
    out.set(0, 0, 0);
    for (let s = 0; s < 6; s++) out.add(new Vector3().fromBufferAttribute(position, ring * 6 + s));
    return out.divideScalar(6);
  };
  const { curve } = tendril;
  // Bent, straight up, and folded to a point: none may produce NaN.
  const bends: [number, number, number][][] = [[[0, 1, -1], [2, 1, -3], [0, 1, -5]], [[0, 2, 0], [0, 3, 0], [0, 4, 0]], [[0, 1, 0], [0, 1, 0], [0, 1, 0]]];
  for (const [b, c, d] of bends) {
    curve.v0.set(0, 1, 0);
    curve.v1.set(...b!);
    curve.v2.set(...c!);
    curve.v3.set(...d!);
    tendril.update(0.1, 0.02);
    expect(centre(0).distanceTo(curve.v0)).toBeLessThan(1e-5);
    expect(centre(19).distanceTo(curve.v3)).toBeLessThan(1e-5);
    expect(new Vector3().fromBufferAttribute(position, 0).distanceTo(curve.v0)).toBeCloseTo(0.1);
    expect(new Vector3().fromBufferAttribute(position, 19 * 6).distanceTo(curve.v3)).toBeCloseTo(0.02);
    expect([...position.array, ...normal.array].every(Number.isFinite)).toBe(true);
  }
  expect(geometry.getAttribute('position')).toBe(position);
  expect(position.array).toBe(array);
  tendril.dispose();
});
