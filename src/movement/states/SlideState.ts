// Momentum slide: entry boost, Coulomb friction, slope gravity, slide jump (§9).
import { Vector3 } from 'three';
import type { Profile } from '../../physics/CharacterBody';
import type { MotorContext, MovementState, PoseId } from '../types';
import {
  facingDirection, horizontalSpeed, leaveGround, tryRoll, yawFromDirection,
} from './common';

/** Input further than this from the slide direction doesn't steer. */
const MAX_STEER_ANGLE = (150 * Math.PI) / 180;

const _dir = new Vector3();

export class SlideState implements MovementState {
  readonly id = 'slide';
  readonly snapToGround = true;
  readonly collisionResponse = 'project';
  readonly hints = { sprintDodge: 'Roll' };
  private lastEnd = -Infinity;

  profile(): Profile {
    return 'low';
  }

  enter(ctx: MotorContext): void {
    const s = ctx.tuning.slide;
    let speed = horizontalSpeed(ctx.velocity);
    this.direction(ctx, _dir);
    // The boost never lowers speed or pushes past the cap, and can't be spammed.
    if (ctx.simTime - this.lastEnd >= s.slideBoostCooldown) {
      speed = Math.max(speed, Math.min(speed + s.slideEntryBoost, s.slideBoostMaxSpeed));
    }
    ctx.velocity.set(_dir.x * speed, 0, _dir.z * speed);
    ctx.facingYaw = yawFromDirection(_dir.x, _dir.z);
    ctx.emit('movement:slideStarted', { speed });
  }

  update(ctx: MotorContext, dt: number): void {
    if (this.trySlideJump(ctx) || tryRoll(ctx)) return;

    const s = ctx.tuning.slide;
    if (this.finished(ctx)) {
      ctx.transition('ground');
      return;
    }
    let speed = horizontalSpeed(ctx.velocity);
    this.direction(ctx, _dir);

    // Gravity along the ground plane, projected on the slide direction.
    const n = ctx.ground.normal;
    const downhill = ctx.tuning.air.gravity * n.y * (n.x * _dir.x + n.z * _dir.z);
    speed += downhill * s.slideSlopeGravityScale * dt;
    speed = Math.max(0, speed - s.slideFriction * dt);
    this.steer(ctx, _dir, speed, dt);

    ctx.velocity.set(_dir.x * speed, 0, _dir.z * speed);
    ctx.facingYaw = yawFromDirection(_dir.x, _dir.z);
  }

  postMove(ctx: MotorContext): void {
    if (!ctx.ground.grounded) leaveGround(ctx);
  }

  exit(ctx: MotorContext): void {
    this.lastEnd = ctx.simTime;
    ctx.emit('movement:slideEnded', { speed: horizontalSpeed(ctx.velocity) });
  }

  pose(): PoseId {
    return 'slide';
  }

  private direction(ctx: MotorContext, out: Vector3): Vector3 {
    const { x, z } = ctx.velocity;
    const speed = Math.hypot(x, z);
    return speed > 0.05 ? out.set(x / speed, 0, z / speed) : facingDirection(ctx.facingYaw, out);
  }

  private finished(ctx: MotorContext): boolean {
    const s = ctx.tuning.slide;
    const t = ctx.timeInState;
    return (
      horizontalSpeed(ctx.velocity) < s.slideExitSpeed ||
      (!ctx.intents.slideHeld && t >= s.slideMinDuration - 1e-9) ||
      (s.slideMaxDuration > 0 && t >= s.slideMaxDuration - 1e-9)
    );
  }

  private steer(ctx: MotorContext, dir: Vector3, speed: number, dt: number): void {
    const { wishDir, wishMag } = ctx.intents;
    if (wishMag === 0) return;
    const angle = Math.atan2(dir.x * wishDir.z - dir.z * wishDir.x, dir.x * wishDir.x + dir.z * wishDir.z);
    if (Math.abs(angle) >= MAX_STEER_ANGLE) return;
    const limit = (ctx.tuning.slide.slideSteering / Math.max(speed, 1)) * dt;
    const turn = Math.max(-limit, Math.min(limit, angle));
    const cos = Math.cos(turn);
    const sin = Math.sin(turn);
    dir.set(dir.x * cos - dir.z * sin, 0, dir.x * sin + dir.z * cos);
  }

  private trySlideJump(ctx: MotorContext): boolean {
    if (ctx.headBlocked || !ctx.intents.consume('jump', ctx.tuning.air.jumpBufferTime)) return false;
    const s = ctx.tuning.slide;
    this.direction(ctx, _dir);
    ctx.velocity.addScaledVector(_dir, s.slideJumpBoost);
    ctx.velocity.y = s.slideJumpVelocity;
    ctx.emit('movement:jumped', { kind: 'slide' });
    ctx.transition('air', { jumped: true });
    return true;
  }
}
