import type { Profile } from '../../physics/CharacterBody';
import { createLocoParams, locomote } from '../locomotion';
import type { MotorContext, MovementState, PoseId } from '../types';
import {
  horizontalSpeed, leaveGround, rotateFacingToward, tryGroundJump, tryRoll, trySlide,
} from './common';

/** Run, sprint and crouch gaits. */
export class GroundState implements MovementState {
  readonly id = 'ground';
  readonly snapToGround = true;
  readonly collisionResponse = 'project';
  private readonly loco = createLocoParams();

  profile(ctx: MotorContext): Profile {
    return ctx.intents.slideHeld ? 'low' : 'standing';
  }

  enter(ctx: MotorContext): void {
    ctx.velocity.y = 0;
  }

  update(ctx: MotorContext, dt: number): void {
    if (tryGroundJump(ctx) || tryRoll(ctx) || trySlide(ctx)) return;

    const g = ctx.tuning.ground;
    const { wishDir, wishMag, sprintHeld } = ctx.intents;
    const p = this.loco;
    p.maxSpeed =
      (ctx.profile === 'low' ? g.crouchSpeed : sprintHeld ? g.sprintSpeed : g.runSpeed) * ctx.moveSpeedScale;
    // Snappy up to run speed, then sprint builds.
    p.accel = horizontalSpeed(ctx.velocity) < g.runSpeed ? g.groundAccel : g.sprintAccel;
    p.noInputDecel = p.reverseDecel = g.groundDecel;
    p.turnGrip = g.groundTurnGrip;
    p.overspeedFriction = g.groundFriction;
    p.reverseAngleDeg = g.reverseAngle;
    locomote(ctx.velocity, wishDir, wishMag, p, dt);
    ctx.velocity.y = 0;
    if (wishMag > 0) rotateFacingToward(ctx, wishDir, g.rotationSpeed, dt);
  }

  postMove(ctx: MotorContext): void {
    if (!ctx.ground.grounded) leaveGround(ctx);
  }

  exit(): void {}

  pose(ctx: MotorContext): PoseId {
    const speed = horizontalSpeed(ctx.velocity);
    if (ctx.profile === 'low') return 'crouch';
    if (speed < 0.5) return 'idle';
    const { sprintConfirmed } = ctx.intents;
    return sprintConfirmed && speed > ctx.tuning.ground.runSpeed * 0.9 ? 'sprint' : 'run';
  }
}
