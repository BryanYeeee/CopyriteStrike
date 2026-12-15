// Dodge roll: a fast burst that decays into run speed (docs/movement-system.md §10).
import { Vector3 } from 'three';
import { lerp } from '../../core/math';
import type { Profile } from '../../physics/CharacterBody';
import type { MotorContext, MovementState, PoseId } from '../types';
import {
  facingDirection, horizontalSpeed, leaveGround, tryGroundJump, yawFromDirection,
} from './common';

export class RollState implements MovementState {
  readonly id = 'roll';
  readonly snapToGround = true;
  readonly collisionResponse = 'project';
  private readonly dir = new Vector3(0, 0, -1);
  private entrySpeed = 0;
  private peakSpeed = 0;
  private duration = 0;
  private lastEnd = -Infinity;

  profile(): Profile {
    return 'low';
  }

  cooldownLeft(ctx: MotorContext): number {
    return Math.max(0, this.lastEnd + ctx.tuning.roll.rollRecoveryTime - ctx.simTime);
  }

  canEnter(ctx: MotorContext): boolean {
    return this.cooldownLeft(ctx) <= 1e-9;
  }

  enter(ctx: MotorContext): void {
    const r = ctx.tuning.roll;
    const { wishDir, wishMag } = ctx.intents;
    if (wishMag > 0) this.dir.copy(wishDir);
    else facingDirection(ctx.facingYaw, this.dir);
    ctx.facingYaw = yawFromDirection(this.dir.x, this.dir.z);
    this.entrySpeed = Math.max(0, ctx.velocity.x * this.dir.x + ctx.velocity.z * this.dir.z);
    this.peakSpeed = Math.max(r.rollSpeed, this.entrySpeed);
    this.duration = r.rollDuration; // captured: a change applies to the next roll
    ctx.velocity.y = 0;
    ctx.emit('movement:rollStarted', { dir: { x: this.dir.x, z: this.dir.z } });
  }

  update(ctx: MotorContext, dt: number): void {
    const t = ctx.timeInState;
    const canCancel = t >= ctx.tuning.roll.rollJumpCancel * this.duration - 1e-9;
    if (canCancel && t < this.duration && tryGroundJump(ctx)) return;
    if (t >= this.duration - 1e-9) {
      ctx.transition('ground');
      return;
    }
    const speed = this.speedAt(ctx, t);
    this.steer(ctx, speed, dt);
    ctx.velocity.set(this.dir.x * speed, 0, this.dir.z * speed);
    ctx.facingYaw = yawFromDirection(this.dir.x, this.dir.z);
  }

  postMove(ctx: MotorContext): void {
    if (!ctx.ground.grounded) leaveGround(ctx);
  }

  exit(ctx: MotorContext): void {
    this.lastEnd = ctx.simTime;
    ctx.emit('movement:rollEnded', { dir: { x: this.dir.x, z: this.dir.z } });
  }

  pose(): PoseId {
    return 'roll';
  }

  progress(ctx: MotorContext): number {
    return this.duration > 0 ? Math.min(1, ctx.timeInState / this.duration) : 1;
  }

  private speedAt(ctx: MotorContext, t: number): number {
    const r = ctx.tuning.roll;
    if (t < r.rollRampTime) {
      const x = t / r.rollRampTime;
      return lerp(this.entrySpeed, this.peakSpeed, x * x * (3 - 2 * x));
    }
    const run = ctx.tuning.ground.runSpeed;
    return run + (this.peakSpeed - run) * Math.exp(-r.rollFriction * (t - r.rollRampTime));
  }

  private steer(ctx: MotorContext, speed: number, dt: number): void {
    const { wishDir, wishMag } = ctx.intents;
    // A wall may have turned the roll: follow what is left of the velocity.
    const actual = horizontalSpeed(ctx.velocity);
    if (actual > 0.5) this.dir.set(ctx.velocity.x / actual, 0, ctx.velocity.z / actual);
    if (wishMag === 0) return;
    const { dir } = this;
    const angle = Math.atan2(dir.x * wishDir.z - dir.z * wishDir.x, dir.x * wishDir.x + dir.z * wishDir.z);
    const limit = (ctx.tuning.roll.rollSteering / Math.max(speed, 1)) * dt;
    const turn = Math.max(-limit, Math.min(limit, angle));
    const cos = Math.cos(turn);
    const sin = Math.sin(turn);
    dir.set(dir.x * cos - dir.z * sin, 0, dir.x * sin + dir.z * cos);
  }
}
