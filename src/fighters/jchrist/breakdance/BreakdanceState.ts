// jchrist.breakdance: the body spins on the floor while 3 is held (docs/j-christ-kit.md §9).
// Ignores jump, dodge and slide; WASD only drifts him. Presses are left in the buffer, so a
// jump still fires the moment control returns.
import { Vector3 } from 'three';
import type { MotorContext, MovementState, PoseId } from '../../../movement/types';
import type { Profile } from '../../../physics/CharacterBody';
import type { BreakdanceTuning } from './tuning';

export const BREAKDANCE_STATE = 'jchrist.breakdance';
export type BreakdancePhase = 'spin' | 'recover';

const _target = new Vector3();
const _delta = new Vector3();

export class BreakdanceState implements MovementState {
  readonly id = BREAKDANCE_STATE;
  readonly snapToGround = true;
  readonly collisionResponse = 'project';
  readonly hints = { sprintDodge: 'Locked', slide: 'Locked' };
  phase: BreakdancePhase = 'spin';
  private phaseTime = 0;
  private releaseRequested = false;

  constructor(private readonly tuning: BreakdanceTuning) {}

  profile(): Profile {
    return 'low';
  }

  /** Only the module's release, or leaving the ground, ends it. */
  canBeInterrupted(): boolean {
    return false;
  }

  /** Called when 3 is let go, or the time limit is up. */
  release(): void {
    this.releaseRequested = true;
  }

  enter(ctx: MotorContext): void {
    this.phase = 'spin';
    this.phaseTime = 0;
    this.releaseRequested = false;
    ctx.velocity.y = 0;
  }

  update(ctx: MotorContext, dt: number): void {
    const t = this.tuning;
    this.phaseTime += dt;
    if (this.phase === 'spin' && this.releaseRequested) {
      this.phase = 'recover';
      this.phaseTime = 0;
    }
    if (this.phase === 'recover' && this.phaseTime >= t.breakdanceRecovery) {
      ctx.transition('ground');
      return;
    }
    // Drift toward the stick at a slow speed; getting up, no drift at all.
    const { wishDir, wishMag } = ctx.intents;
    const speed = this.phase === 'spin' ? t.breakdanceMoveSpeed * wishMag : 0;
    _target.set(wishDir.x * speed, 0, wishDir.z * speed);
    _delta.set(_target.x - ctx.velocity.x, 0, _target.z - ctx.velocity.z);
    const length = _delta.length();
    const step = ctx.tuning.ground.groundDecel * dt;
    if (length <= step) {
      ctx.velocity.x = _target.x;
      ctx.velocity.z = _target.z;
    } else {
      ctx.velocity.x += (_delta.x / length) * step;
      ctx.velocity.z += (_delta.z / length) * step;
    }
    ctx.velocity.y = 0;
  }

  postMove(ctx: MotorContext): void {
    if (!ctx.ground.grounded) {
      ctx.velocity.y = Math.max(0, ctx.measuredVy);
      ctx.transition('air');
    }
  }

  exit(): void {
    this.releaseRequested = false;
  }

  pose(): PoseId {
    return this.phase === 'spin' ? 'jchrist.breakdance' : 'jchrist.breakdanceUp';
  }

  /** Through getting up, 0..1. */
  progress(): number {
    const length = this.tuning.breakdanceRecovery;
    return this.phase === 'recover' && length > 0 ? Math.min(1, this.phaseTime / length) : 0;
  }
}
