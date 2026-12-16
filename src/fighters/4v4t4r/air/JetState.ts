import { createLocoParams, locomote } from '../../../movement/locomotion';
import { rotateFacingToward } from '../../../movement/states/common';
import type { MotorContext, MovementState } from '../../../movement/types';
import type { AirTuning } from './tuning';

export const JET_ID = '4v4t4r.jet';

/** Seconds of jet fuel burnt since she last stood on something. */
export interface JetFuel { spent: number }

/** Air's second jump: thrust while Space is held. */
export class JetState implements MovementState {
  readonly id = JET_ID;
  readonly snapToGround = false;
  readonly collisionResponse = 'project';
  readonly hints = { sprintDodge: 'Air roll' };
  private readonly locomotion = createLocoParams();

  constructor(
    private readonly tuning: AirTuning, private readonly fuel: JetFuel,
    /** The tank's size now. */
    private readonly capacity: () => number = () => tuning.jetFuel,
    /** 1, or less when something weighs her down. */
    private readonly flight: () => number = () => 1,
  ) {}

  profile() { return 'standing' as const; }
  pose(): typeof JET_ID { return JET_ID; }

  canEnter(ctx: MotorContext): boolean {
    return !ctx.ground.grounded && !ctx.headBlocked && this.fuel.spent < this.capacity();
  }

  enter(): void {}
  exit(): void {}

  update(ctx: MotorContext, dt: number): void {
    const t = this.tuning;
    if (!ctx.intents.jumpHeld || this.fuel.spent >= this.capacity() - 1e-9) {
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
    const rise = t.jetRiseMax * this.flight();
    // A faster rise from elsewhere is kept, and bleeds off under gravity.
    v.y = v.y < rise
      ? Math.min(rise, v.y + t.jetThrust * this.flight() * dt)
      : Math.max(rise, v.y - air.gravity * dt);

    const drive = this.locomotion;
    drive.maxSpeed = (ctx.intents.sprintHeld ? ground.sprintSpeed : ground.runSpeed) * ctx.moveSpeedScale * this.flight();
    drive.accel = drive.reverseDecel = air.airAccel * t.jetAirAccel;
    drive.noInputDecel = 0;
    drive.turnGrip = ground.groundTurnGrip * air.airControl;
    drive.overspeedFriction = air.airFriction;
    drive.reverseAngleDeg = ground.reverseAngle;
    locomote(v, ctx.intents.wishDir, ctx.intents.wishMag, drive, dt);

    const heading = Math.hypot(v.x, v.z) > 1 ? v : ctx.intents.cameraForward;
    rotateFacingToward(ctx, heading, ground.rotationSpeed, dt);
  }

  postMove(ctx: MotorContext): void {
    if (ctx.ground.grounded && ctx.velocity.y <= 0) ctx.transition('air');
  }
}
