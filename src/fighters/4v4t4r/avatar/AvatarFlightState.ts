import { createLocoParams, locomote } from '../../../movement/locomotion';
import { rotateFacingToward } from '../../../movement/states/common';
import type { MotorContext, MovementState } from '../../../movement/types';
import type { AvatarTuning } from './tuning';

export const FLIGHT_ID = '4v4t4r.avatarFlight';
/** How fast a climb or dive settles with neither held (m/s²). */
const LEVEL = 35;

/** Seconds of the opening rise still to run. */
export interface Rise { left: number }

export class AvatarFlightState implements MovementState {
  readonly id = FLIGHT_ID;
  readonly snapToGround = false;
  readonly collisionResponse = 'project';
  readonly hints = {};
  private readonly locomotion = createLocoParams();

  constructor(private readonly tuning: AvatarTuning, private readonly rise: Rise) {}

  profile() { return 'standing' as const; }
  pose(): typeof FLIGHT_ID { return FLIGHT_ID; }
  canEnter(): boolean { return true; }
  enter(): void {}
  exit(): void {}

  update(ctx: MotorContext, dt: number): void {
    const t = this.tuning;
    const v = ctx.velocity;
    if (this.rise.left > 0) {
      v.set(0, t.riseHeight / Math.max(dt, t.riseTime), 0);
      return;
    }
    const { wishDir, wishMag, jumpHeld, slideHeld, cameraForward } = ctx.intents;
    const drive = this.locomotion;
    drive.maxSpeed = t.flySpeed * ctx.moveSpeedScale;
    // She glides on: slow to turn, slower to stop.
    drive.accel = drive.reverseDecel = t.flyAccel;
    drive.noInputDecel = t.flyDrift;
    drive.turnGrip = t.flyAccel;
    drive.overspeedFriction = ctx.tuning.air.airFriction;
    drive.reverseAngleDeg = 180;
    locomote(v, wishDir, wishMag, drive, dt);
    const want = jumpHeld ? t.climb : slideHeld ? -t.descend : 0;
    const rate = (want === 0 ? LEVEL : t.flyAccel) * dt;
    v.y += Math.max(-rate, Math.min(rate, want - v.y));
    rotateFacingToward(ctx, cameraForward, ctx.tuning.ground.rotationSpeed, dt);
  }

  postMove(ctx: MotorContext): void {
    if (ctx.ground.grounded && ctx.velocity.y < 0) ctx.velocity.y = 0;
  }
}
