// fnj.elbow: a held jump. He leaps high, hangs, tips over and comes down elbow first (§12).
import { Vector3 } from 'three';
import type { MotorContext, MovementState, PoseId } from '../../../movement/types';
import type { Profile } from '../../../physics/CharacterBody';
import type { SuitTuning } from './tuning';

export const ELBOW = 'fnj.elbow';
/** Slower than this, he has reached the top (m/s). */
const TOP = 3;
/** He gives up on a floor that never comes (s). */
const LONGEST_FALL = 4;
/** Something in the way can't leave him floating (m/s). */
const SLOWEST_FALL = 6;
const _way = new Vector3();

export type ElbowPhase = 'rise' | 'hang' | 'drop' | 'landed';

export class ElbowState implements MovementState {
  readonly id = ELBOW;
  readonly snapToGround = false;
  readonly collisionResponse = 'project';
  readonly hints = { sprintDodge: 'Locked', slide: 'Locked' };
  phase: ElbowPhase = 'rise';
  /** Where he is going: kept up to date by the owner until he drops. */
  readonly target = new Vector3();
  /** How high above it the drop began (m). */
  height = 0;
  private time = 0;

  constructor(private readonly t: SuitTuning, private readonly slam: () => void) {}

  profile(): Profile { return 'standing'; }
  canBeInterrupted(): boolean { return true; }

  enter(ctx: MotorContext): void {
    this.go('rise');
    ctx.velocity.y = this.t.leapSpeed;
  }

  private go(phase: ElbowPhase): void {
    this.phase = phase;
    this.time = 0;
  }

  update(ctx: MotorContext, dt: number): void {
    const { t } = this;
    const v = ctx.velocity;
    this.time += dt;
    if (this.phase === 'rise') {
      const keep = Math.exp(-t.leapDrag * dt);
      v.x *= keep;
      v.z *= keep;
      v.y -= t.gravity * dt;
      if (v.y <= TOP) this.go('hang');
    } else if (this.phase === 'hang') {
      v.multiplyScalar(Math.exp(-14 * dt));
      if (this.time < t.hangTime) return;
      this.height = Math.max(0, ctx.position.y - this.target.y);
      _way.subVectors(this.target, ctx.position);
      if (_way.y > -0.5) _way.y = -0.5;
      v.copy(_way.normalize()).multiplyScalar(t.dropSpeed);
      this.go('drop');
    } else if (this.phase === 'drop') {
      // Straight at it, unless a wall turned him aside.
      v.y = Math.min(v.y, -SLOWEST_FALL);
      // The last tick goes just as far as the mark.
      _way.subVectors(this.target, ctx.position).setY(0);
      const step = Math.hypot(v.x, v.z) * dt, left = Math.max(0, (_way.x * v.x + _way.z * v.z) / Math.max(1e-6, Math.hypot(v.x, v.z)));
      if (left < step) {
        v.x *= left / step;
        v.z *= left / step;
      }
      if (this.time > LONGEST_FALL) ctx.transition('air');
    } else {
      v.set(0, 0, 0);
      if (this.time >= t.dropRecovery) ctx.transition(ctx.ground.grounded ? 'ground' : 'air');
    }
  }

  postMove(ctx: MotorContext): void {
    if (this.phase !== 'drop' || !ctx.ground.grounded) return;
    ctx.velocity.set(0, 0, 0);
    this.go('landed');
    this.slam();
  }

  exit(): void {}

  pose(): PoseId { return `fnj.${this.phase}`; }
  progress(): number { return 0; }
}
