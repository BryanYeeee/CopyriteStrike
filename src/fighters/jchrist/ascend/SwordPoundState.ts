// jchrist.swordPound (docs/characters/j-christ.md §9.8): toss the sword up and forward, leap after it,
// catch it at the apex and pound straight down. Windup only on the ground. The sword's flight is a
// pure function of the state's clock and where he is, so the catch always lines up.
import { Vector3 } from 'three';
import type { MotorContext, MovementState, PoseId } from '../../../movement/types';
import type { Profile } from '../../../physics/CharacterBody';
import type { SwordTuning } from './swordTuning';
import type { ThrownView } from './ThrownSword';

export const POUND_STATE = 'jchrist.swordPound';
export type PoundPhase = 'windup' | 'toss' | 'hang' | 'pound' | 'land';
/** The short hold at the apex while he grabs the sword (s). */
export const POUND_HANG = 0.08;
/** Where he catches it: above his head (m, at his feet origin). */
const CATCH_HEIGHT = 2.4;
/** Where the toss leaves his hands (m above his feet). */
const TOSS_HEIGHT = 1.3;
/** End-over-end turns on the way up. */
const FLIPS = 2;
const _forward = new Vector3();
const _right = new Vector3();

const smooth = (t: number) => t * t * (3 - 2 * t);

export class SwordPoundState implements MovementState {
  readonly id = POUND_STATE;
  readonly collisionResponse = 'project';
  phase: PoundPhase = 'windup';
  private phaseTime = 0;
  private apex = 0.3;
  private impacted = false;
  readonly impactAt = new Vector3();
  private readonly tossFrom = new Vector3();
  private readonly feet = new Vector3();
  private facing = 0;

  constructor(private readonly t: SwordTuning) {}

  get snapToGround(): boolean {
    return this.phase === 'windup' || this.phase === 'land';
  }

  get hints() {
    return this.phase === 'land' ? { sprintDodge: 'Roll', jump: 'Jump' } : { sprintDodge: 'Locked', slide: 'Locked' };
  }

  profile(): Profile {
    return 'standing';
  }

  canBeInterrupted(by: string): boolean {
    return by.startsWith('combat') || (this.phase === 'land' && this.phaseTime >= 0.05);
  }

  takeImpact(): boolean {
    const was = this.impacted;
    this.impacted = false;
    return was;
  }

  enter(ctx: MotorContext): void {
    this.impacted = false;
    this.phaseTime = 0;
    this.facing = ctx.facingYaw;
    if (ctx.ground.grounded) {
      this.phase = 'windup';
      ctx.velocity.set(0, 0, 0);
    } else {
      this.toss(ctx); // in the air the windup is skipped
    }
  }

  private toss(ctx: MotorContext): void {
    const t = this.t;
    const grounded = ctx.ground.grounded;
    this.phase = 'toss';
    this.phaseTime = 0;
    this.tossFrom.copy(ctx.position).setY(ctx.position.y + TOSS_HEIGHT);
    if (grounded) {
      ctx.velocity.y = t.poundJump;
      ctx.velocity.x = -Math.sin(this.facing) * t.poundForward;
      ctx.velocity.z = -Math.cos(this.facing) * t.poundForward;
    } else {
      ctx.velocity.y = Math.max(ctx.velocity.y, t.poundAirHop);
    }
    this.apex = Math.max(0.05, ctx.velocity.y / Math.max(ctx.tuning.air.gravity, 1e-3));
  }

  update(ctx: MotorContext, dt: number): void {
    this.phaseTime += dt;
    const t = this.t;
    this.feet.copy(ctx.position);
    if (this.phase === 'windup') {
      ctx.velocity.set(0, 0, 0);
      if (this.phaseTime >= t.tossWindup) this.toss(ctx);
    } else if (this.phase === 'toss') {
      ctx.velocity.y -= ctx.tuning.air.gravity * dt;
      if (ctx.velocity.y <= 0 || ctx.headBlocked) this.hang(ctx);
    } else if (this.phase === 'hang') {
      ctx.velocity.set(0, 0, 0);
      if (this.phaseTime >= POUND_HANG) {
        this.phase = 'pound';
        this.phaseTime = 0;
        ctx.velocity.set(0, -t.poundSpeed, 0);
      }
    } else if (this.phase === 'pound') {
      ctx.velocity.set(0, -t.poundSpeed, 0);
    } else {
      ctx.velocity.set(0, -1, 0);
      const buffer = ctx.tuning.input.actionBufferTime;
      const cancel = this.phaseTime >= 0.05 &&
        (ctx.intents.peek('jump', buffer) || ctx.intents.peek('dodge', buffer));
      if (cancel || this.phaseTime >= t.poundLand) ctx.transition('ground');
    }
  }

  private hang(ctx: MotorContext): void {
    this.phase = 'hang';
    this.phaseTime = 0;
    ctx.velocity.set(0, 0, 0);
  }

  postMove(ctx: MotorContext): void {
    if (this.phase !== 'pound' || !ctx.ground.grounded) return;
    this.phase = 'land';
    this.phaseTime = 0;
    this.impacted = true;
    this.impactAt.copy(ctx.position);
    ctx.velocity.set(0, 0, 0);
  }

  exit(): void {
    this.phase = 'windup';
  }

  pose(): PoseId {
    return this.phase === 'windup' ? 'jchrist.ascendGather'
      : this.phase === 'pound' ? 'jchrist.swordSlamDive'
        : this.phase === 'land' ? 'jchrist.swordSlamKneel' : 'jchrist.swordSlamHang';
  }

  progress(): number {
    const length = this.phase === 'windup' ? this.t.tossWindup : this.phase === 'land' ? this.t.poundLand : 1;
    return Math.min(1, this.phaseTime / Math.max(length, 1e-3));
  }

  /**
   * The tossed sword, as a function of the clock and where he is now: it rises from his hands to
   * a point over his head, turning end over end, and arrives pointing straight down at the apex.
   */
  flight(out: ThrownPose, feet: Vector3): void {
    out.away = this.phase === 'toss';
    if (!out.away) return;
    const s = Math.min(1, this.phaseTime / this.apex);
    const k = smooth(s);
    out.position.set(feet.x, feet.y + CATCH_HEIGHT, feet.z);
    out.position.x = this.tossFrom.x + (out.position.x - this.tossFrom.x) * k;
    out.position.y = this.tossFrom.y + (out.position.y - this.tossFrom.y) * k + 0.6 * Math.sin(Math.PI * s);
    out.position.z = this.tossFrom.z + (out.position.z - this.tossFrom.z) * k;
    // End over end in the plane of his facing, ending point-down.
    const angle = -Math.PI / 2 + Math.PI * 2 * FLIPS * (1 - s);
    _forward.set(-Math.sin(this.facing), 0, -Math.cos(this.facing));
    _right.set(0, 1, 0);
    out.direction.copy(_forward).multiplyScalar(Math.cos(angle)).addScaledVector(_right, Math.sin(angle));
    out.roll = 0;
  }
}

/** A writable ThrownView. */
export class ThrownPose implements ThrownView {
  away = false;
  readonly position = new Vector3();
  readonly direction = new Vector3(0, -1, 0);
  roll = 0;
}
