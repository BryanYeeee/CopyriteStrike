import { BoxGeometry } from 'three';
import { mergeGeometries } from 'three/addons/utils/BufferGeometryUtils.js';

const diagonal = Math.SQRT1_2;
const corners = [1, diagonal, 0, -diagonal, -1, -diagonal, 0, diagonal];

/** Interpolate along straight octagon edges, keeping the phase continuous across turns. */
export function octCos(angle: number): number {
  const step = angle * (4 / Math.PI);
  const i = Math.floor(step);
  const a = corners[i & 7]!;
  return a + (corners[(i + 1) & 7]! - a) * (step - i);
}

export function octSin(angle: number): number {
  return octCos(angle - Math.PI / 2);
}

/** Three offset courses give the slab and boulder a shared, chipped profile. */
export function blockRock() {
  return mergeGeometries([
    new BoxGeometry(1.22, 0.42, 1.28).translate(-0.08, -0.58, 0.04),
    new BoxGeometry(1.74, 0.74, 1.62),
    new BoxGeometry(1.36, 0.45, 1.2).translate(0.09, 0.595, -0.09),
  ]);
}
