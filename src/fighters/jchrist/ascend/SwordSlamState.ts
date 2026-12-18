// jchrist.swordSlam (docs/characters/j-christ.md §9.6): hang, dive, impact, kneel. One per airtime.
// The state only moves him; the ability reads `takeImpact()` and deals the hit.
import { Vector3 } from 'three';
import type { MotorContext, MovementState, PoseId } from '../../../movement/types';
import type { Profile } from '../../../physics/CharacterBody';
import type { SwordTuning } from './swordTuning';

export const SLAM_STATE = 'jchrist.swordSlam';
export type SlamPhase = 'hang' | 'dive' | 'kneel';
/** Horizontal speed kept on entering the dive. */
const KEEP = 0.3;
/** Steering toward the aim while diving (m/s²). */
const STEER = 14;
const MAX_DIVE = 90;

export class SwordSlamState implements MovementState {
  readonly id = SLAM_STATE;
  readonly collisionResponse = 'project';
  phase: SlamPhase = 'hang';
  private phaseTime = 0;
  private impacted = false;
  readonly impactAt = new Vector3();

  constructor(private readonly t: SwordTuning) {}

  get snapToGround(): boolean {
    return this.phase === 'kneel';
  }

  get hints() {
    return this.phase === 'kneel' ? { sprintDodge: 'Roll', jump: 'Jump' } : { sprintDodge: 'Locked', slide: 'Locked' };
  }

  profile(): Profile {
    return 'standing';
  }

  /** Launches and the like always break it; Jump or Roll break the kneel once its lock is over. */
  canBeInterrupted(by: string): boolean {
    return by.startsWith('combat') || (this.phase === 'kneel' && this.phaseTime >= this.t.slamKneelLock);
  }

  /** The impact since the last call, once. */
  takeImpact(): boolean {
    const was = this.impacted;
    this.impacted = false;
    return was;
  }

  enter(ctx: MotorContext): void {
    this.phase = 'hang';
    this.phaseTime = 0;
    this.impacted = false;
    ctx.velocity.set(0, 0, 0);
  }

  update(ctx: MotorContext, dt: number): void {
    this.phaseTime += dt;
    const t = this.t;
    if (this.phase === 'hang') {
      ctx.velocity.set(0, 0, 0);
      if (this.phaseTime >= t.slamHang) {
        this.phase = 'dive';
        this.phaseTime = 0;
        ctx.velocity.x *= KEEP;
        ctx.velocity.z *= KEEP;
        ctx.velocity.y = -t.slamDiveSpeed;
      }
    } else if (this.phase === 'dive') {
      ctx.velocity.y = Math.max(-MAX_DIVE, ctx.velocity.y - t.slamDiveAccel * dt);
      const { wishDir, wishMag } = ctx.intents;
      ctx.velocity.x = ctx.velocity.x + wishDir.x * wishMag * STEER * dt;
      ctx.velocity.z = ctx.velocity.z + wishDir.z * wishMag * STEER * dt;
    } else {
      ctx.velocity.set(0, -1, 0);
      const buffer = ctx.tuning.input.actionBufferTime;
      const cancel = this.phaseTime >= t.slamKneelLock &&
        (ctx.intents.peek('jump', buffer) || ctx.intents.peek('dodge', buffer));
      // Ground takes the buffered jump or roll on its first tick.
      if (cancel || this.phaseTime >= t.slamKneel) ctx.transition('ground');
    }
  }

  postMove(ctx: MotorContext): void {
    if (this.phase !== 'dive' || !ctx.ground.grounded) return;
    this.phase = 'kneel';
    this.phaseTime = 0;
    this.impacted = true;
    this.impactAt.copy(ctx.position);
    ctx.velocity.set(0, 0, 0);
  }

  exit(): void {
    this.phase = 'hang';
  }

  pose(): PoseId {
    return this.phase === 'hang' ? 'jchrist.swordSlamHang'
      : this.phase === 'dive' ? 'jchrist.swordSlamDive' : 'jchrist.swordSlamKneel';
  }

  progress(): number {
    const t = this.t;
    const length = this.phase === 'hang' ? t.slamHang : this.phase === 'kneel' ? t.slamKneel : 1;
    return Math.min(1, this.phaseTime / Math.max(length, 1e-3));
  }
}
