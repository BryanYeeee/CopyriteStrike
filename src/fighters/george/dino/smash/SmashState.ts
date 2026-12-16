// george.smash: the dinosaur's charged jump (docs/characters/george-pig.md §11). Holding Space
// crouches and charges; letting go (or a full charge) leaps, higher and further the longer it
// was held. The landing is the ability's business.
import { MathUtils } from 'three';
import { Vector3 } from 'three';
import { facingDirection, horizontalSpeed } from '../../../../movement/states/common';
import type { MotorContext, MovementState, PoseId } from '../../../../movement/types';
import type { Profile } from '../../../../physics/CharacterBody';
import type { DinoSmashTuning } from './tuning';

export const SMASH_STATE = 'george.smash';
const _dir = new Vector3();
/** A tap still crouches for a beat. */
const MIN_HOLD = 0.06;

export class SmashState implements MovementState {
  readonly id = SMASH_STATE;
  readonly snapToGround = true;
  readonly collisionResponse = 'project';
  readonly hints = { sprintDodge: 'Charging', slide: 'Charging' };
  /** 0..1, live while charging and kept for the leap. */
  charge = 0;
  /** True from the leap until the ability has seen it. */
  leapt = false;

  constructor(private readonly t: DinoSmashTuning) {}

  profile(): Profile {
    return 'standing';
  }

  canBeInterrupted(): boolean {
    return true;
  }

  enter(): void {
    this.charge = 0;
    this.leapt = false;
  }

  update(ctx: MotorContext, dt: number): void {
    const t = this.t;
    const v = ctx.velocity;
    const k = Math.exp(-t.smashMoveScale * dt);
    v.x *= k;
    v.z *= k;
    if (!ctx.ground.grounded) {
      ctx.transition('air');
      return;
    }
    v.y = 0;
    this.charge = Math.min(1, ctx.timeInState / t.smashChargeTime);
    if (this.charge >= 1 || (!ctx.intents.jumpHeld && ctx.timeInState >= MIN_HOLD)) this.leap(ctx);
  }

  postMove(ctx: MotorContext): void {
    if (!ctx.ground.grounded) ctx.transition('air');
  }

  exit(): void {}

  pose(): PoseId {
    return 'george.smash';
  }

  progress(): number {
    return this.charge;
  }

  private leap(ctx: MotorContext): void {
    const t = this.t;
    const c = this.charge;
    const v = ctx.velocity;
    const { wishDir, wishMag } = ctx.intents;
    if (wishMag > 0) _dir.copy(wishDir);
    else facingDirection(ctx.facingYaw, _dir);
    const forward = t.smashForward * c;
    const keep = horizontalSpeed(v) > 0 ? 0.5 : 0;
    v.x = v.x * keep + _dir.x * forward;
    v.z = v.z * keep + _dir.z * forward;
    v.y = MathUtils.lerp(t.smashMinVelocity, t.smashMaxVelocity, c);
    this.leapt = true;
    ctx.emit('ability:used', { ability: 'george.smash', variant: 'leap', charge: c });
    ctx.transition('air', { launched: true });
  }
}
