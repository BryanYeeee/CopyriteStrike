// The double jump: a short dip, then a heave upward (docs/characters/f-and-j.md §6.3).
import { MathUtils } from 'three';
import { lerp } from '../../../core/math';
import type { MotorContext, MovementState, PoseId } from '../../../movement/types';
import type { Profile } from '../../../physics/CharacterBody';
import type { VaultTuning } from '../tuning';

export const VAULT = 'fnj.vault';

export class VaultState implements MovementState {
  readonly id = VAULT;
  readonly snapToGround = false;
  readonly collisionResponse = 'project';
  private from = 0;

  constructor(private readonly tuning: VaultTuning) {}

  profile(): Profile { return 'standing'; }

  enter(ctx: MotorContext): void { this.from = ctx.velocity.y; }

  update(ctx: MotorContext, dt: number): void {
    const { loadTime, sink, heaveTime, launchSpeed, boost } = this.tuning;
    const v = ctx.velocity;
    const time = ctx.timeInState + dt;
    if (time < loadTime) {
      v.y = lerp(this.from, -sink, MathUtils.smoothstep(time, 0, loadTime));
      return;
    }
    if (time < loadTime + heaveTime) {
      v.y = lerp(-sink, launchSpeed, MathUtils.smoothstep(time, loadTime, loadTime + heaveTime));
      return;
    }
    const { wishDir, wishMag } = ctx.intents;
    v.y = launchSpeed;
    if (wishMag > 0) {
      v.x += wishDir.x * boost;
      v.z += wishDir.z * boost;
    }
    ctx.transition('air', { launched: true });
  }

  /** A graze of the floor during the dip doesn't end it: the heave is coming. */
  postMove(): void {}
  exit(): void {}

  pose(ctx: MotorContext): PoseId {
    return ctx.timeInState < this.tuning.loadTime ? 'doubleJump' : 'jump';
  }

  progress(ctx: MotorContext): number {
    return Math.min(1, ctx.timeInState / (this.tuning.loadTime + this.tuning.heaveTime));
  }
}
