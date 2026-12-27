// fnj.hold: held still for a pose or a change of body, until whoever asked lets go.
import type { MotorContext, MovementState, PoseId } from '../../../movement/types';
import { horizontalSpeed } from '../../../movement/states/common';
import type { Profile } from '../../../physics/CharacterBody';

export const HOLD = 'fnj.hold';
/** Seconds for the entry speed to reach zero. */
const SETTLE = 0.14;

export class HoldState implements MovementState {
  readonly id = HOLD;
  readonly snapToGround = true;
  readonly collisionResponse = 'project';
  readonly hints = { sprintDodge: 'Locked', slide: 'Locked' };
  release = false;
  private speed = 0;
  private rise = 0;

  profile(): Profile { return 'standing'; }
  canBeInterrupted(): boolean { return this.release; }

  enter(ctx: MotorContext): void {
    this.release = false;
    this.speed = horizontalSpeed(ctx.velocity);
    this.rise = ctx.velocity.y;
  }

  /** In the air he hangs. */
  update(ctx: MotorContext, dt: number): void {
    const v = ctx.velocity;
    const keep = Math.max(0, 1 - (ctx.timeInState + dt) / SETTLE);
    const speed = horizontalSpeed(v);
    if (speed > 1e-4) {
      v.x *= this.speed * keep / speed;
      v.z *= this.speed * keep / speed;
    }
    v.y = ctx.ground.grounded ? 0 : this.rise * keep;
    if (this.release) ctx.transition(ctx.ground.grounded ? 'ground' : 'air');
  }

  postMove(): void {}
  exit(): void { this.release = false; }
  pose(): PoseId { return 'idle'; }
  progress(): number { return 0; }
}
