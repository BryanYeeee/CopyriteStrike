// jchrist.swordSlam (docs/characters/j-christ.md §9.6, changed): hang, dive, impact, kneel. One per
// airtime. The dive goes forward at an angle, not straight down, and builds its speed rather than
// starting at full tilt. `kind` is 'slam' (1) or 'strike' (LMB: steeper forward, with the slam line).
// The state only moves him; the ability reads `takeImpact()` and deals the hit.
import { Vector3 } from 'three';
import type { MotorContext, MovementState, PoseId } from '../../../movement/types';
import type { Profile } from '../../../physics/CharacterBody';
import type { SwordTuning } from './swordTuning';

export const SLAM_STATE = 'jchrist.swordSlam';
export type SlamPhase = 'hang' | 'dive' | 'kneel';
export type SlamKind = 'slam' | 'strike';
const MAX_DIVE = 90;

export class SwordSlamState implements MovementState {
  readonly id = SLAM_STATE;
  readonly collisionResponse = 'project';
  phase: SlamPhase = 'hang';
  kind: SlamKind = 'slam';
  /** How far he fell from the start of the slam to the ground (m). */
  dropHeight = 0;
  private startY = 0;
  private speed = 0;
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

  enter(ctx: MotorContext, _from: string, payload?: unknown): void {
    this.kind = payload === 'strike' ? 'strike' : 'slam';
    this.startY = ctx.position.y;
    this.dropHeight = 0;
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
        this.speed = t.slamDiveSpeed * t.slamDiveStart;
        this.steer(ctx);
      }
    } else if (this.phase === 'dive') {
      this.speed = Math.min(MAX_DIVE, this.speed + t.slamDiveAccel * dt);
      this.steer(ctx);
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
    this.dropHeight = Math.max(0, this.startY - ctx.position.y);
    ctx.velocity.set(0, 0, 0);
  }

  /** Down and forward: at `slamDiveAngle` off vertical (steeper for the LMB strike), toward his facing. */
  private steer(ctx: MotorContext): void {
    const t = this.t;
    const angle = ((this.kind === 'strike' ? t.strikeDiveAngle : t.slamDiveAngle) * Math.PI) / 180;
    ctx.velocity.x = -Math.sin(ctx.facingYaw) * Math.sin(angle) * this.speed;
    ctx.velocity.z = -Math.cos(ctx.facingYaw) * Math.sin(angle) * this.speed;
    ctx.velocity.y = -Math.cos(angle) * this.speed;
  }

  exit(): void {
    this.phase = 'hang';
  }

  pose(): PoseId {
    if (this.kind === 'strike' && this.phase !== 'hang') {
      return this.phase === 'dive' ? 'jchrist.swordStrikeDive' : 'jchrist.swordStrikeLand';
    }
    return this.phase === 'hang' ? 'jchrist.swordSlamHang'
      : this.phase === 'dive' ? 'jchrist.swordSlamDive' : 'jchrist.swordSlamKneel';
  }

  progress(): number {
    const t = this.t;
    const length = this.phase === 'hang' ? t.slamHang : this.phase === 'kneel' ? t.slamKneel : 1;
    return Math.min(1, this.phaseTime / Math.max(length, 1e-3));
  }
}
