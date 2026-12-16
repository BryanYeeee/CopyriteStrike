// george.transform: the body is busy being eaten, grown or shrunk (docs/characters/george-pig.md
// §11.1). Velocity eases to zero, every intent is ignored, and nothing may interrupt it until the
// ability lets go (`release`), when it hands over to `ground` or `air`.
import { horizontalSpeed } from '../../../movement/states/common';
import type { MotorContext, MovementState, PoseId } from '../../../movement/types';
import type { Profile } from '../../../physics/CharacterBody';

export const TRANSFORM_STATE = 'george.transform';
/** Seconds for the entry speed to reach zero. */
const SETTLE = 0.15;

export class TransformState implements MovementState {
  readonly id = TRANSFORM_STATE;
  readonly snapToGround = true;
  readonly collisionResponse = 'project';
  readonly hints = { sprintDodge: 'Locked', slide: 'Locked' };
  /** Set by the ability when the transformation is over. */
  release = false;
  private startSpeed = 0;
  /** What the pose shows (0..1 through the whole transformation), set by the ability. */
  amount = 0;

  profile(): Profile {
    return 'standing';
  }

  canBeInterrupted(): boolean {
    return this.release;
  }

  enter(ctx: MotorContext): void {
    this.release = false;
    this.startSpeed = horizontalSpeed(ctx.velocity);
  }

  update(ctx: MotorContext, dt: number): void {
    const v = ctx.velocity;
    const k = Math.max(0, 1 - ctx.timeInState / SETTLE);
    const speed = horizontalSpeed(v);
    if (speed > 1e-4) {
      const wanted = this.startSpeed * k;
      v.x *= wanted / speed;
      v.z *= wanted / speed;
    }
    v.y = ctx.ground.grounded ? 0 : v.y - ctx.tuning.air.gravity * dt;
    if (this.release) ctx.transition(ctx.ground.grounded ? 'ground' : 'air');
  }

  postMove(): void {}

  exit(): void {
    this.release = false;
  }

  pose(): PoseId {
    return 'idle';
  }

  progress(): number {
    return this.amount;
  }
}
