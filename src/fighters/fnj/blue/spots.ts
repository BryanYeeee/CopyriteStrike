// Where the five arms hold whoever they catch: a ring round J. The sim and the view share it.
import { MathUtils, type Vector3 } from 'three';
import { SIZE } from '../duo/formation';

export const ARMS = 5;
/** J's middle above his feet (m). */
export const MIDDLE = 1.2;
/** Times how big he is. */
const RING = 1.6 * SIZE;
/** Every other one hangs a little higher. */
const STAGGER = 0.3;

/** The middle of whoever arm `i` holds, once pulled in. `feet`: J's, `size`: how big he is. */
export function spotOf(i: number, feet: Readonly<Vector3>, size: number, out: Vector3): Vector3 {
  const angle = 2 * Math.PI * i / ARMS;
  return out.set(feet.x + size * RING * Math.sin(angle), feet.y + MIDDLE + size * (i % 2 ? STAGGER : -STAGGER), feet.z - size * RING * Math.cos(angle));
}

/** On the way there from where they were caught. `share`: of the time it takes. */
export function pulled(from: Readonly<Vector3>, spot: Readonly<Vector3>, share: number, out: Vector3): Vector3 {
  return out.lerpVectors(from, spot, MathUtils.clamp(share, 0, 1));
}
