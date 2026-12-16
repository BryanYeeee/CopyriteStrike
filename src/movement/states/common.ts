// Helpers the states share.
import { Vector3 } from 'three';
import { angleDelta } from '../../core/math';
import type { MotorContext } from '../types';

export function horizontalSpeed(v: Vector3): number {
  return Math.hypot(v.x, v.z);
}

/** Yaw 0 faces −Z. */
export function yawFromDirection(x: number, z: number): number {
  return Math.atan2(-x, -z);
}

export function facingDirection(yaw: number, out: Vector3): Vector3 {
  return out.set(-Math.sin(yaw), 0, -Math.cos(yaw));
}

export function rotateFacingToward(
  ctx: MotorContext, dir: Vector3, rateDeg: number, dt: number,
): void {
  const delta = angleDelta(ctx.facingYaw, yawFromDirection(dir.x, dir.z));
  const limit = ((rateDeg * Math.PI) / 180) * dt;
  ctx.facingYaw += Math.max(-limit, Math.min(limit, delta));
}

/** Starts a ground jump from any grounded state. False if the press wasn't there. */
export function tryGroundJump(ctx: MotorContext): boolean {
  if (ctx.headBlocked || !ctx.intents.consume('jump', ctx.tuning.air.jumpBufferTime)) return false;
  ctx.velocity.y = ctx.tuning.air.jumpVelocity;
  ctx.emit('movement:jumped', { kind: 'ground' });
  ctx.transition('air', { jumped: true });
  return true;
}

export function canSlide(ctx: MotorContext): boolean {
  return (
    horizontalSpeed(ctx.velocity) >= ctx.tuning.slide.slideMinEntrySpeed && ctx.canEnter('slide')
  );
}

export function tryRoll(ctx: MotorContext): boolean {
  if (!ctx.canEnter('roll')) return false;
  if (!ctx.intents.consume('dodge', ctx.tuning.input.actionBufferTime)) return false;
  ctx.transition('roll');
  return true;
}

export function trySlide(ctx: MotorContext): boolean {
  if (!canSlide(ctx)) return false;
  if (!ctx.intents.consume('slide', ctx.tuning.input.actionBufferTime)) return false;
  ctx.transition('slide');
  return true;
}

/**
 * Leaving the ground without a jump: keep the climb of a ramp as upward speed. The payload goes
 * to the air state (a gait that isn't `ground` passes `{ coyote: true }` to keep coyote time).
 */
export function leaveGround(ctx: MotorContext, payload?: unknown): void {
  ctx.velocity.y = Math.max(0, ctx.measuredVy);
  ctx.transition('air', payload);
}
