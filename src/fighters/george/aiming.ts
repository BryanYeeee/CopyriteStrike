// Pointing moves at the crosshair. The same idea as the other fighters' aiming.ts, kept to what
// George needs; his origins come from GeorgeBody, never from `def.body`.
import type { Vector3 } from 'three';
import { yawFromDirection } from '../../movement/states/common';
import type { AbilityContext } from '../types';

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
