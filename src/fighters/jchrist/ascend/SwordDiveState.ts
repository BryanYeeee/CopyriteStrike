// jchrist.swordDive (docs/characters/j-christ.md §9.7): the whole Sword Throw move. He winds up like
// he is chucking a heavy spear, throws, crouches into a charge, then flies at the sword in a
// superman dive (no gravity, steering toward where it is now). Within reach he catches it and
// leaves carrying `diveExitSpeed`. A wall or `diveMaxTime` ends the dive and the sword flies back.
import { Vector3 } from 'three';
import { moveToward } from '../../../core/math';
import { yawFromDirection } from '../../../movement/states/common';
import type { MotorContext, MovementState, PoseId } from '../../../movement/types';
import type { Profile } from '../../../physics/CharacterBody';
import type { SwordTuning } from './swordTuning';
import type { ThrownSword } from './ThrownSword';

export const DIVE_STATE = 'jchrist.swordDive';
export type DivePhase = 'windup' | 'charge' | 'fly';
/** Within this distance (m) of the sword he catches it. */
export const CATCH_RANGE = 1.2;
/** A tick that moved less than this share of what it planned has hit a wall. */
const BLOCKED = 0.4;
/** Body centre above his feet (m). */
const CENTRE = 1;
/** How hard he brakes into the windup (m/s²). */
const BRAKE = 45;
const _to = new Vector3();

export class SwordDiveState implements MovementState {
  readonly id = DIVE_STATE;
  readonly collisionResponse = 'project';
  readonly hints = { sprintDodge: 'Locked', slide: 'Locked', jump: 'Locked' };
  phase: DivePhase = 'windup';
  /** The way he is flying, for the effect. */
  readonly direction = new Vector3(0, 0, -1);
  /** How the last dive ended. */
  outcome: 'caught' | 'blocked' | 'timeout' | 'lost' | null = null;
  private time = 0;
  private planned = 0;
  private throwNow = false;
  private readonly from = new Vector3();

  constructor(private readonly t: SwordTuning, private readonly sword: ThrownSword) {}

  get snapToGround(): boolean {
    return this.phase !== 'fly';
  }

  profile(): Profile {
    return 'standing';
  }

  canBeInterrupted(by: string): boolean {
    return by.startsWith('combat');
  }

  /** The release since the last call, once: the ability throws the sword then. */
  takeThrow(): boolean {
    const was = this.throwNow;
    this.throwNow = false;
    return was;
  }

  enter(): void {
    this.time = 0;
    this.outcome = null;
    this.planned = 0;
    this.throwNow = false;
    this.phase = this.t.throwWindup > 0 ? 'windup' : 'charge';
    if (this.phase === 'charge') this.throwNow = true;
  }

  update(ctx: MotorContext, dt: number): void {
    this.time += dt;
    const t = this.t;
    if (this.phase === 'windup') {
      // Dig in: a heavy throw stops him where he stands.
      ctx.velocity.x = moveToward(ctx.velocity.x, 0, BRAKE * dt);
      ctx.velocity.z = moveToward(ctx.velocity.z, 0, BRAKE * dt);
      ctx.velocity.y = Math.min(ctx.velocity.y, 0);
      if (this.time >= t.throwWindup) {
        this.phase = 'charge';
        this.time = 0;
        this.throwNow = true;
      }
      return;
    }
    if (this.phase === 'charge') {
      ctx.velocity.set(0, ctx.velocity.y > 0 ? 0 : -1, 0);
      if (this.time >= t.diveDelay) {
        this.phase = 'fly';
        this.time = 0;
      }
      return;
    }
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
    if (this.phase !== 'fly' || this.outcome || this.planned <= 0) return;
    if (ctx.position.distanceTo(this.from) < this.planned * BLOCKED) {
      this.sword.recall();
      this.finish(ctx, 'blocked');
    }
  }

  exit(): void {
    this.planned = 0;
    this.phase = 'windup';
  }

  private finish(ctx: MotorContext, how: 'caught' | 'blocked' | 'timeout' | 'lost'): void {
    this.outcome = how;
    ctx.transition(ctx.ground.grounded && how !== 'caught' ? 'ground' : 'air');
  }

  pose(): PoseId {
    return this.phase === 'windup' ? 'jchrist.swordSpearWindup'
      : this.phase === 'charge' ? 'jchrist.swordDiveCharge' : 'jchrist.swordDive';
  }

  progress(): number {
    const length = this.phase === 'windup' ? this.t.throwWindup : this.phase === 'charge' ? this.t.diveDelay : 1;
    return Math.min(1, this.time / Math.max(length, 1e-3));
  }
}
