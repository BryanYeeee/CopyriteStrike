// jchrist.swordDive (docs/characters/j-christ.md §9.7): a superman dive straight at the thrown sword,
// no gravity, steering toward where it is now. Within reach he catches it and leaves the state
// carrying `diveExitSpeed`. A wall or `diveMaxTime` ends it early and the sword flies back.
import { Vector3 } from 'three';
import { yawFromDirection } from '../../../movement/states/common';
import type { MotorContext, MovementState, PoseId } from '../../../movement/types';
import type { Profile } from '../../../physics/CharacterBody';
import type { SwordTuning } from './swordTuning';
import type { ThrownSword } from './ThrownSword';

export const DIVE_STATE = 'jchrist.swordDive';
/** Within this distance (m) of the sword he catches it. */
export const CATCH_RANGE = 1.2;
/** A tick that moved less than this share of what it planned has hit a wall. */
const BLOCKED = 0.4;
/** Body centre above his feet (m). */
const CENTRE = 1;
const _to = new Vector3();

export class SwordDiveState implements MovementState {
  readonly id = DIVE_STATE;
  readonly snapToGround = false;
  readonly collisionResponse = 'project';
  readonly hints = { sprintDodge: 'Locked', slide: 'Locked', jump: 'Locked' };
  /** The way he is flying, for the effect. */
  readonly direction = new Vector3(0, 0, -1);
  /** How the last dive ended. */
  outcome: 'caught' | 'blocked' | 'timeout' | 'lost' | null = null;
  private time = 0;
  private planned = 0;
  private readonly from = new Vector3();

  constructor(private readonly t: SwordTuning, private readonly sword: ThrownSword) {}

  profile(): Profile {
    return 'standing';
  }

  canBeInterrupted(by: string): boolean {
    return by.startsWith('combat');
  }

  enter(ctx: MotorContext): void {
    this.time = 0;
    this.outcome = null;
    this.planned = 0;
    ctx.velocity.set(0, 0, 0);
  }

  update(ctx: MotorContext, dt: number): void {
    this.time += dt;
    const t = this.t;
    if (!this.sword.away) {
      this.finish(ctx, 'lost'); // put away, or it came home on its own
      return;
    }
    _to.copy(this.sword.position);
    _to.y -= CENTRE;
    _to.sub(ctx.position);
    const distance = _to.length();
    if (distance <= CATCH_RANGE) {
      this.sword.catchIt();
      this.finish(ctx, 'caught');
      ctx.velocity.copy(this.direction).multiplyScalar(t.diveExitSpeed);
      return;
    }
    if (this.time >= t.diveMaxTime) {
      this.sword.recall();
      this.finish(ctx, 'timeout');
      return;
    }
    this.direction.copy(_to).divideScalar(distance);
    ctx.velocity.copy(this.direction).multiplyScalar(t.diveSpeed);
    ctx.facingYaw = yawFromDirection(this.direction.x, this.direction.z);
    this.from.copy(ctx.position);
    this.planned = t.diveSpeed * dt;
  }

  postMove(ctx: MotorContext): void {
    if (this.outcome || this.planned <= 0) return;
    if (ctx.position.distanceTo(this.from) < this.planned * BLOCKED) {
      this.sword.recall();
      this.finish(ctx, 'blocked');
    }
  }

  exit(): void {
    this.planned = 0;
  }

  private finish(ctx: MotorContext, how: 'caught' | 'blocked' | 'timeout' | 'lost'): void {
    this.outcome = how;
    ctx.transition(ctx.ground.grounded && how !== 'caught' ? 'ground' : 'air');
  }

  pose(): PoseId {
    return 'jchrist.swordDive';
  }
}
