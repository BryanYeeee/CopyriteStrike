// Pointing moves at the crosshair.
import type { Vector3 } from 'three';
import { yawFromDirection } from '../../movement/states/common';
import type { AbilityContext } from '../types';
import { isBusy } from './busy';
import { WALL_ID } from './wallCrawl/WallCrawlState';

export const aimYaw = (ctx: AbilityContext): number =>
  yawFromDirection(ctx.aim.dir.x, ctx.aim.dir.z);

/** Turns the body to the aim. On a wall the model is laid against it and keeps its heading. */
export function faceAim(ctx: AbilityContext): void {
  const { stateId } = ctx.motor.snapshot;
  if (stateId !== WALL_ID && !isBusy(stateId)) ctx.motor.face(aimYaw(ctx));
}

/** The heading a shot leaves from: the aim, or the body's own on a wall. */
export function shotYaw(ctx: AbilityContext): number {
  const { stateId, facingYaw } = ctx.motor.snapshot;
  return stateId === WALL_ID ? facingYaw : aimYaw(ctx);
}

/** Unit vector from `from` to what the crosshair rests on. */
export function towardAim(ctx: AbilityContext, from: Vector3, out: Vector3): Vector3 {
  const { point, dir } = ctx.aim;
  out.copy(point).sub(from);
  // Something hard against the camera can put the aim point behind the hand.
  if (out.dot(dir) <= 0) return out.copy(dir);
  return out.normalize();
}
