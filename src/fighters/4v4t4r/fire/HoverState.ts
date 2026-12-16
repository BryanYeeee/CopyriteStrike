import { createLocoParams, locomote } from '../../../movement/locomotion';
import { rotateFacingToward } from '../../../movement/states/common';
import type { MotorContext, MovementState } from '../../../movement/types';
import type { FireTuning } from './tuning';

export const HOVER_ID = '4v4t4r.hover';

/** Seconds of hover fuel burnt since she last stood on something. */
export interface HoverFuel { spent: number }

/** Fire's hover: the fall is caught, then the height locks while she strafes. */
export class HoverState implements MovementState {
  readonly id = HOVER_ID;
  readonly snapToGround = false;
  readonly collisionResponse = 'project';
  readonly hints = { sprintDodge: 'Air roll' };
  private readonly locomotion = createLocoParams();

  constructor(private readonly tuning: FireTuning, private readonly fuel: HoverFuel) {}

  profile() { return 'standing' as const; }
  pose(): typeof HOVER_ID { return HOVER_ID; }

  canEnter(ctx: MotorContext): boolean {
    return !ctx.ground.grounded && !ctx.headBlocked && this.fuel.spent < this.tuning.hoverFuel;
  }

  enter(): void {}
  exit(): void {}

  update(ctx: MotorContext, dt: number): void {
    const t = this.tuning;
    if (!ctx.intents.jumpHeld || this.fuel.spent >= t.hoverFuel - 1e-9) {
      ctx.transition('air', { powered: true });
      return;
    }
    if (ctx.canEnter('airRoll') && ctx.intents.consume('dodge', ctx.tuning.input.actionBufferTime)) {
      ctx.transition('airRoll');
      return;
    }
    this.fuel.spent += dt;

    const { ground, air } = ctx.tuning;
    const v = ctx.velocity;
    const step = t.hoverCatch * dt;
    v.y = v.y > 0 ? Math.max(0, v.y - step) : Math.min(0, v.y + step);

    const drive = this.locomotion;
    drive.maxSpeed = t.hoverSpeed * ctx.moveSpeedScale;
    drive.accel = drive.reverseDecel = t.hoverAccel;
    drive.noInputDecel = t.hoverBrake;
    drive.turnGrip = ground.groundTurnGrip;
    drive.overspeedFriction = air.airFriction;
    drive.reverseAngleDeg = ground.reverseAngle;
    locomote(v, ctx.intents.wishDir, ctx.intents.wishMag, drive, dt);
    rotateFacingToward(ctx, ctx.intents.cameraForward, ground.rotationSpeed, dt);
  }

  postMove(ctx: MotorContext): void {
    if (ctx.ground.grounded) ctx.transition('air');
  }
}
