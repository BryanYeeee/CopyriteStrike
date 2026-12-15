import { createLocoParams, locomote } from '../../movement/locomotion';
import type { MotorContext, MovementState } from '../../movement/types';
import type { TechniqueTuning } from './tuning';

export const GLIDE_ID = '4v4t4r.glide';

export class GlideState implements MovementState {
  readonly id = GLIDE_ID;
  readonly snapToGround = false;
  readonly collisionResponse = 'project';
  readonly hints = { sprintDodge: 'Air roll', slide: 'Glide' };
  private readonly locomotion = createLocoParams();

  constructor(private readonly tuning: TechniqueTuning) {}
  canEnter(ctx: MotorContext): boolean {
    return !ctx.ground.grounded && !ctx.headBlocked && ctx.profile === 'standing';
  }
  profile() { return 'standing' as const; }
  pose(): typeof GLIDE_ID { return GLIDE_ID; }
  enter(): void {}
  exit(): void {}

  update(ctx: MotorContext, dt: number): void {
    const intent = ctx.intents;
    const air = ctx.tuning.air;
    if ((ctx.airJumpsLeft > 0 && intent.peek('jump', air.jumpBufferTime)) ||
        (ctx.canEnter('airRoll') && intent.peek('dodge', ctx.tuning.input.actionBufferTime))) {
      ctx.transition('air', { powered: true });
      return;
    }
    const drive = this.locomotion;
    drive.maxSpeed = this.tuning.glideSpeed * ctx.moveSpeedScale;
    drive.accel = drive.reverseDecel = air.airAccel * 0.6;
    drive.noInputDecel = 0;
    drive.turnGrip = ctx.tuning.ground.groundTurnGrip * air.airControl;
    drive.overspeedFriction = air.airFriction;
    drive.reverseAngleDeg = ctx.tuning.ground.reverseAngle;
    locomote(ctx.velocity, intent.wishDir, intent.wishMag, drive, dt);
    const fall = this.tuning.glideFallSpeed;
    // Keep upward momentum and cap descent once the glider is open.
    ctx.velocity.y = Math.max(-fall, ctx.velocity.y - air.gravity * dt);
  }

  postMove(ctx: MotorContext): void {
    if (ctx.ground.grounded && ctx.velocity.y <= 0) ctx.transition('air');
  }
}
