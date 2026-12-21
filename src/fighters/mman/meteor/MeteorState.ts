// The dive (docs/characters/m-man.md §10.1): a hop if on foot, head over heels, straight down, and
// a superhero landing. The ability reads `impacted` and does the hitting.
import type { MotorContext, MovementState, PoseId } from '../../../movement/types';
import type { MeteorTuning } from './tuning';

export const METEOR = 'mman.meteor';
/** Turns of the screwdriver a metre fallen (art). */
const TWIST = 0.09;

export type MeteorPhase = 'hop' | 'windup' | 'dive' | 'kneel';

export class MeteorState implements MovementState {
  readonly id = METEOR;
  readonly snapToGround = false;
  readonly collisionResponse = 'project';
  readonly hints = { sprintDodge: '', slide: '', jump: '' };
  phase: MeteorPhase = 'windup';
  time = 0;
  /** Metres dived, set on landing. */
  fall = 0;
  impacted = false;
  /** The kneel was cut short by a button. */
  cancelled = false;
  private startY = 0;
  private speed = 0;
  private turns = 0;

  constructor(private readonly tuning: MeteorTuning) {}

  profile() { return 'standing' as const; }
  /** A punch or a zoom may follow the kneel. */
  canBeInterrupted(): boolean { return this.phase === 'kneel' && this.time >= this.tuning.cancelAfter; }

  enter(ctx: MotorContext): void {
    this.time = this.turns = this.fall = 0;
    this.impacted = this.cancelled = false;
    this.phase = ctx.ground.grounded ? 'hop' : 'windup';
    if (this.phase === 'hop') ctx.velocity.set(0, this.tuning.groundHop, 0);
  }

  exit(): void {}

  update(ctx: MotorContext, dt: number): void {
    const t = this.tuning;
    this.time += dt;
    const v = ctx.velocity;
    if (this.phase !== 'kneel') ctx.intents.consume('jump', ctx.tuning.air.jumpBufferTime);
    switch (this.phase) {
      case 'hop':
        v.x = v.z = 0;
        v.y -= ctx.tuning.air.gravity * dt;
        if (v.y <= 0) this.next('windup');
        return;
      case 'windup':
        v.set(0, 0, 0);
        if (this.time >= t.windup) {
          this.next('dive');
          this.speed = t.startSpeed;
          this.startY = ctx.position.y;
        }
        return;
      case 'dive':
        this.speed = Math.min(t.maxSpeed, this.speed + t.accel * dt);
        this.turns += this.speed * dt * TWIST;
        v.set(0, -this.speed, 0);
        return;
      case 'kneel':
        v.set(0, 0, 0);
        // Space leaves the jump buffered, so the ground state takes it.
        if (this.cancelled || this.time >= t.kneel ||
          (this.time >= t.cancelAfter && ctx.intents.jumpHeld)) ctx.transition('ground');
    }
  }

  postMove(ctx: MotorContext): void {
    if (this.phase !== 'dive' || !ctx.ground.grounded) return;
    this.fall = Math.max(0, this.startY - ctx.position.y);
    this.impacted = true;
    this.next('kneel');
    ctx.velocity.set(0, 0, 0);
  }

  pose(): PoseId {
    return this.phase === 'dive' ? METEOR : `${METEOR}.${this.phase}`;
  }

  /** The dive's screw, as a share of a turn; else how far through the phase. */
  progress(): number {
    if (this.phase === 'dive') return this.turns % 1;
    const length = this.phase === 'windup' ? this.tuning.windup
      : this.phase === 'kneel' ? this.tuning.kneel : 0.3;
    return length > 0 ? Math.min(1, this.time / length) : 1;
  }

  private next(phase: MeteorPhase): void {
    this.phase = phase;
    this.time = 0;
  }
}
