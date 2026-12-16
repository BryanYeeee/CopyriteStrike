import { rotateFacingToward } from '../../../movement/states/common';
import type { MotorContext, MovementState } from '../../../movement/types';
import type { FireTuning } from './tuning';

export const DIVE_ID = '4v4t4r.fireDive';
/** A dive that finds no floor gives up (s). */
const FAILSAFE = 2.5;
/** Keeps her pressed to the floor through the kneel (m/s). */
const SETTLE = 2;

/** Hang with a fist to the sky, drop like a stone, land in a kneel. */
export class DiveState implements MovementState {
  readonly id = DIVE_ID;
  readonly snapToGround = false;
  readonly collisionResponse = 'project';
  readonly hints = {};
  private landedAt: number | null = null;
  private phase = 0;

  constructor(private readonly tuning: FireTuning, private readonly onImpact: () => void) {}

  profile() { return 'standing' as const; }
  pose(): typeof DIVE_ID { return DIVE_ID; }
  /** 0 hanging, 0.5 diving, 1 kneeling. */
  progress(): number { return this.phase; }

  canEnter(ctx: MotorContext): boolean {
    return !ctx.ground.grounded;
  }

  enter(): void {
    this.landedAt = null;
    this.phase = 0;
  }

  exit(): void {}

  update(ctx: MotorContext, dt: number): void {
    const t = this.tuning;
    const v = ctx.velocity;
    if (this.landedAt !== null) {
      v.set(0, -SETTLE, 0);
      if (ctx.timeInState - this.landedAt >= t.kneelTime - 1e-9) ctx.transition('ground');
      return;
    }
    if (ctx.timeInState < t.diveHang) {
      v.set(0, 0, 0);
    } else if (ctx.timeInState >= FAILSAFE) {
      ctx.transition('air', { powered: true });
      return;
    } else {
      this.phase = 0.5;
      const steer = t.diveSteer * ctx.intents.wishMag;
      v.set(ctx.intents.wishDir.x * steer, -t.diveSpeed, ctx.intents.wishDir.z * steer);
    }
    rotateFacingToward(ctx, ctx.intents.cameraForward, ctx.tuning.ground.rotationSpeed, dt);
  }

  postMove(ctx: MotorContext): void {
    if (this.landedAt !== null || this.phase === 0 || !ctx.ground.grounded) return;
    this.landedAt = ctx.timeInState;
    this.phase = 1;
    ctx.velocity.set(0, 0, 0);
    this.onImpact();
  }
}
