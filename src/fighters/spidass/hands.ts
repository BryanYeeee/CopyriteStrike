// Where shots leave from, in the sim: fixed points beside the chest, whatever the model does
// (docs/spidass-kit.md §1). Body geometry, not tuning.
import type { Vector3 } from 'three';

export type Hand = 'L' | 'R';

/** Share of standing height; metres to the side and in front. */
const HEIGHT = 0.8;
const SIDE = 0.32;
const FORWARD = 0.25;

export function handPoint(
  feet: Vector3, facingYaw: number, standingHeight: number, hand: Hand, out: Vector3,
): Vector3 {
  const sin = Math.sin(facingYaw);
  const cos = Math.cos(facingYaw);
  const side = hand === 'R' ? SIDE : -SIDE;
  return out.set(
    feet.x + cos * side - sin * FORWARD,
    feet.y + standingHeight * HEIGHT,
    feet.z - sin * side - cos * FORWARD,
  );
}
