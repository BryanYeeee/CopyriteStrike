// fnj.elbow: a held jump. He leaps high, hangs, tips over and comes down elbow first (§12). A punch in
// the air skips to the drop, fist first.
import { Vector3 } from 'three';
import type { MotorContext, MovementState, PoseId } from '../../../movement/types';
import type { Profile } from '../../../physics/CharacterBody';
import type { Hand } from './Punches';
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
  /** The hand he punches the ground with; null for the elbow. */
  fist: Hand | null = null;
  private diving = false;
  private time = 0;

  constructor(private readonly t: SuitTuning, private readonly slam: () => void) {}

  /** Down at once, fist first: from the leap, or from any jump once this state is entered. */
  dive(fist: Hand): void {
    this.fist = fist;
    this.diving = true;
  }

  profile(): Profile { return 'standing'; }
  canBeInterrupted(): boolean { return true; }

  enter(ctx: MotorContext): void {
    if (this.diving) {
      this.drop(ctx);
      return;
    }
    this.fist = null;
    this.go('rise'); // the jump just carries on: a second kick would feel like a double jump
  }

  private go(phase: ElbowPhase): void {
    this.phase = phase;
    this.time = 0;
  }

  private drop(ctx: MotorContext): void {
    this.diving = false;
    this.height = Math.max(0, ctx.position.y - this.target.y);
    _way.subVectors(this.target, ctx.position);
    if (_way.y > -0.5) _way.y = -0.5;
    ctx.velocity.copy(_way.normalize()).multiplyScalar(this.t.dropSpeed);
    this.go('drop');
  }

  update(ctx: MotorContext, dt: number): void {
    const { t } = this;
    const v = ctx.velocity;
    this.time += dt;
    if (this.diving) this.drop(ctx);
    if (this.phase === 'rise') {
      const keep = Math.exp(-t.leapDrag * dt);
      v.x *= keep;
      v.z *= keep;
      v.y -= t.leapGravity * dt;
      if (v.y <= TOP) this.go('hang');
    } else if (this.phase === 'hang') {
      v.multiplyScalar(Math.exp(-14 * dt));
      if (this.time >= t.hangTime) this.drop(ctx);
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
      if (this.time >= (this.fist ? t.fistRecovery : t.dropRecovery)) ctx.transition(ctx.ground.grounded ? 'ground' : 'air');
    }
  }

  postMove(ctx: MotorContext): void {
    if (this.phase !== 'drop' || !ctx.ground.grounded) return;
    ctx.velocity.set(0, 0, 0);
    this.go('landed');
    this.slam();
  }

  exit(): void { this.diving = false; }

  pose(): PoseId {
    if (!this.fist) return `fnj.${this.phase}`;
    return `fnj.${this.phase === 'landed' ? 'kneel' : 'dive'}-${this.fist}`;
  }
  progress(): number { return 0; }
}
