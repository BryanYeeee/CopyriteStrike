// Pointing hand moves at the crosshair. The same idea as Spidass's, kept to what J Christ needs.
import type { Vector3 } from 'three';
import { yawFromDirection } from '../../movement/states/common';
import type { AbilityContext } from '../types';

export type Hand = 'L' | 'R';

/** Share of standing height; metres to the side. Body geometry, not tuning. */
const HAND_HEIGHT = 0.75;
const HAND_SIDE = 0.35;

/** A fixed point beside the chest, whatever the model does. */
export function handPoint(
  feet: Vector3, facingYaw: number, standingHeight: number, hand: Hand, out: Vector3,
): Vector3 {
  const side = hand === 'R' ? HAND_SIDE : -HAND_SIDE;
  return out.set(
    feet.x + Math.cos(facingYaw) * side,
    feet.y + standingHeight * HAND_HEIGHT,
    feet.z - Math.sin(facingYaw) * side,
  );
}

export const aimYaw = (ctx: AbilityContext): number =>
  yawFromDirection(ctx.aim.dir.x, ctx.aim.dir.z);

/** Unit vector from `from` to what the crosshair rests on. */
export function towardAim(ctx: AbilityContext, from: Vector3, out: Vector3): Vector3 {
  const { point, dir } = ctx.aim;
  out.copy(point).sub(from);
  // Something hard against the camera can put the aim point behind the hand.
  if (out.dot(dir) <= 0) return out.copy(dir);
  return out.normalize();
}
