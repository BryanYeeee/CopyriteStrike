// fnj.launch: the leader goes to their own place on the flight's path.
import { Vector3 } from 'three';
import type { MotorContext, MovementState, PoseId } from '../../../movement/types';
import type { Profile } from '../../../physics/CharacterBody';

export const LAUNCH = 'fnj.launch';
const _move = new Vector3();

export class LaunchState implements MovementState {
  readonly id = LAUNCH;
  readonly snapToGround = false;
  readonly collisionResponse = 'project';
  readonly hints = { sprintDodge: 'Locked', slide: 'Locked', jump: 'Locked' };
  /** Where the leader's feet belong this tick, and how fast that place is moving. */
  readonly target = new Vector3();
  readonly velocity = new Vector3();
  release = false;
  /** How far off the last move left them (m). */
  short = 0;

  profile(): Profile { return 'standing'; }
  canBeInterrupted(): boolean { return this.release; }
  enter(): void { this.release = false; this.short = 0; }

  update(ctx: MotorContext): void {
    ctx.velocity.copy(this.velocity);
    if (this.release) {
      ctx.transition('air', { launched: true });
      return;
    }
    ctx.setDesiredMove(_move.subVectors(this.target, ctx.position));
  }

  postMove(ctx: MotorContext): void { this.short = ctx.position.distanceTo(this.target); }
  exit(): void { this.release = false; }
  pose(): PoseId { return 'fall'; }
}
