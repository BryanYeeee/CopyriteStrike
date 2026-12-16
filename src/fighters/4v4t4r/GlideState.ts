import { Vector3 } from 'three';
import { horizontalSpeed, rotateFacingToward, yawFromDirection } from '../../movement/states/common';
import { createLocoParams, locomote } from '../../movement/locomotion';
import type { MotorContext, MovementState } from '../../movement/types';
import type { TechniqueTuning } from './tuning';

const UP = new Vector3(0, 1, 0);
export const GLIDE_ID = '4v4t4r.glide';

export class GlideState implements MovementState {
  readonly id = GLIDE_ID;
  readonly snapToGround = false;
  readonly collisionResponse = 'project';
  readonly hints = { sprintDodge: 'Hold to dive', slide: 'Glide' };
  private diving = false;
  private cameraYaw = 0;
  private readonly locomotion = createLocoParams();

  constructor(private readonly tuning: TechniqueTuning) {}
  canEnter(ctx: MotorContext): boolean {
    return !ctx.ground.grounded && !ctx.headBlocked && ctx.profile === 'standing';
  }
  profile() { return 'standing' as const; }
  pose(): typeof GLIDE_ID { return GLIDE_ID; }
  enter(ctx: MotorContext): void {
    this.diving = false;
    ctx.velocity.y = Math.max(ctx.velocity.y, -this.tuning.glideFallSpeed);
    const look = ctx.intents.cameraForward;
    this.cameraYaw = yawFromDirection(look.x, look.z);
  }
  exit(): void {}

  update(ctx: MotorContext, dt: number): void {
    const intent = ctx.intents;
    if (intent.consumeSprintPress()) this.diving = true;
    else if (!intent.sprintHeld) this.diving = false;
    const air = ctx.tuning.air;
    if ((ctx.airJumpsLeft > 0 && intent.peek('jump', air.jumpBufferTime)) ||
        (ctx.canEnter('airRoll') && intent.peek('dodge', ctx.tuning.input.actionBufferTime))) {
      ctx.transition('air', { powered: true });
      return;
    }
    const look = intent.cameraForward;
    const yaw = yawFromDirection(look.x, look.z);
    // Coasting keeps the current course relative to the camera. WASD is already camera-relative.
    if (!intent.wishMag) ctx.velocity.applyAxisAngle(UP, yaw - this.cameraYaw);
    this.cameraYaw = yaw;

    const drive = this.locomotion;
    drive.maxSpeed = this.tuning.glideSpeed * ctx.moveSpeedScale;
    drive.accel = drive.reverseDecel = air.airAccel * 0.6;
    drive.noInputDecel = 0;
    drive.turnGrip = ctx.tuning.ground.groundTurnGrip * air.airControl;
    drive.overspeedFriction = air.airFriction;
    drive.reverseAngleDeg = 180; // Turn through a reversal without braking to a stop.
    locomote(ctx.velocity, intent.wishDir, intent.wishMag, drive, dt);
    const moving = Math.hypot(ctx.velocity.x, ctx.velocity.z) > 0.01;
    rotateFacingToward(ctx, moving ? ctx.velocity : look, ctx.tuning.ground.rotationSpeed, dt);
    this.fly(ctx, drive.maxSpeed, dt);
  }

  private fly(ctx: MotorContext, cruise: number, dt: number): void {
    const v = ctx.velocity;
    const fall = this.tuning.glideFallSpeed;
    const gravity = ctx.tuning.air.gravity;
    const speed = horizontalSpeed(v);
    let forward = speed;

    if (this.diving) {
      v.y = Math.max(-this.tuning.diveSpeed, v.y - gravity * 1.5 * dt);
      // Accelerate along the flight path only once we're descending.
      const descent = Math.max(0, -v.y - fall);
      forward += Math.min(descent, Math.max(0, this.tuning.diveSpeed - speed)) * dt;
    } else if (v.y < -fall) {
      // Redirect descent into forward speed over the pull-out, losing some energy to drag.
      const next = Math.min(-fall, v.y + gravity * 3 * dt);
      const redirected = Math.sqrt(speed * speed + 0.8 * (v.y * v.y - next * next));
      forward = Math.max(speed, Math.min(this.tuning.diveSpeed, redirected));
      v.y = next;
    } else {
      // Pitch up to spend excess speed on lift. Gravity still drains the climb.
      const pitch = Math.max(0, ctx.intents.cameraForward.y);
      const excess = Math.max(0, speed - cruise);
      const climb = Math.min(excess, gravity * 3 * pitch * dt);
      const next = Math.max(-fall, v.y - gravity * dt);
      const rise = Math.min(climb, Math.max(0, pitch * excess - next));
      forward -= rise;
      v.y = next + rise;
    }

    if (speed > 0.001) {
      v.x *= forward / speed;
      v.z *= forward / speed;
    } else if (forward > speed) {
      v.x = -Math.sin(ctx.facingYaw) * forward;
      v.z = -Math.cos(ctx.facingYaw) * forward;
    }
  }

  postMove(ctx: MotorContext): void {
    if (ctx.ground.grounded && ctx.velocity.y <= 0) ctx.transition('air');
  }
}
