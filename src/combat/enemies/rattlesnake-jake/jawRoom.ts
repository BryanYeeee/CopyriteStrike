// Keeps Rattlesnake Jake's chin out of the sand. In head units, in the head's own space. Render only.
import type { Vector3 } from 'three';
import { HINGE } from './headMesh';

/** The underside of his jaw while it is shut: half its width, then where. */
const CHIN = [[0.7, -0.68, -1.3], [0.85, -0.88, -0.6], [0.85, -0.9, 0.2], [0.8, -0.84, 0.95], [0.65, -0.77, 1.5], [0.4, -0.62, 1.8]] as const;
const BACK = CHIN.slice(0, 2), FRONT = CHIN.slice(2);

/** How far the lowest of his jaw is above the middle of his head, opened by `angle`. `up`: which way is up. */
export function jawLow(up: Readonly<Vector3>, angle: number, points: readonly (readonly [number, number, number])[] = CHIN): number {
  const c = Math.cos(angle), s = Math.sin(angle), [, hy, hz] = HINGE;
  let low = Infinity;
  for (const [x, y, z] of points) {
    const dy = y - hy, dz = z - hz;
    low = Math.min(low, up.y * (hy + dy * c - dz * s) + up.z * (hz + dy * s + dz * c) - Math.abs(up.x) * x);
  }
  return low;
}

/** How far to tip his head back (rad) to lift the front of a shut jaw clear, without digging the back of it in. */
export function chinUp(up: Readonly<Vector3>, room: number): number {
  const front = jawLow(up, 0, FRONT), back = jawLow(up, 0, BACK);
  return Math.max(0, Math.min((-room - front) / 1.5, (back - front) / 3));
}

/** The widest he can open, up to `wanted`, with the middle of his head `room` above the sand. */
export function jawRoom(up: Readonly<Vector3>, room: number, wanted: number): number {
  if (jawLow(up, wanted) >= -room) return wanted;
  let shut = 0, open = wanted;
  for (let i = 0; i < 7; i++) {
    const half = (shut + open) / 2;
    if (jawLow(up, half) >= -room) shut = half;
    else open = half;
  }
  return shut;
}
