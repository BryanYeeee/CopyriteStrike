// jchrist.ascend: gather, rise on his own power, then ease back into the air
// (docs/characters/j-christ.md §8). Never sticks to a ceiling.
import { Vector3 } from 'three';
import { moveToward } from '../../../core/math';
import { createLocoParams, locomote } from '../../../movement/locomotion';
import type { MotorContext, MovementState, PoseId } from '../../../movement/types';
import type { Profile } from '../../../physics/CharacterBody';
import type { AscendTuning } from './tuning';

export const ASCEND_STATE = 'jchrist.ascend';
export type AscendPhase = 'startup' | 'rise' | 'recovery';

/** A rise that moved less than this share of what it planned has hit something overhead. */
const CEILING_SHARE = 0.5;

const ease = (t: number) => t * t * (3 - 2 * t);

export class AscendState implements MovementState {
  readonly id = ASCEND_STATE;
  readonly snapToGround = false;
  readonly collisionResponse = 'project';
  phase: AscendPhase = 'startup';
  private phaseTime = 0;
  private endRequested = false;
  private readonly entryHorizontal = new Vector3();
  private riseDriftCap = 0;
  private startY = 0;
  private plannedUp = 0;
  private readonly loco = createLocoParams();

  constructor(private readonly tuning: AscendTuning) {}

  /** Shift and Ctrl are locked while he gathers and rises. */
  get hints() {
    return this.phase === 'recovery'
      ? { sprintDodge: 'Air roll' } : { sprintDodge: 'Locked', slide: 'Locked' };
  }

  /** Startup or rise: the part the gate entry covers. */
  get rising(): boolean {
    return this.phase !== 'recovery';
  }

  profile(): Profile {
    return 'standing';
  }

  /** Nothing interrupts the gather and the rise. */
  canBeInterrupted(): boolean {
    return this.phase === 'recovery';
  }

  /** Straight to recovery (the Holy Slam may start in the rise). */
  forceRecovery(): void {
    this.startRecovery();
  }

  /** Pressing 1 again: end the rise early, into recovery. */
  endRise(): void {
    if (this.rising) this.endRequested = true;
  }

  enter(ctx: MotorContext): void {
    this.phase = 'startup';
    this.phaseTime = 0;
    this.endRequested = false;
    this.entryHorizontal.set(ctx.velocity.x, 0, ctx.velocity.z);
    if (this.tuning.ascendStartup <= 0) this.startRise(ctx);
  }

  update(ctx: MotorContext, dt: number): void {
    const t = this.tuning;
    this.phaseTime += dt;
    if (this.endRequested && this.rising) this.startRecovery();

    if (this.phase === 'startup') {
      const k = Math.min(1, this.phaseTime / t.ascendStartup);
      const keep = 1 + (t.ascendKeepHorizontal - 1) * ease(k);
      ctx.velocity.x = this.entryHorizontal.x * keep;
      ctx.velocity.z = this.entryHorizontal.z * keep;
      ctx.velocity.y = Math.max(ctx.velocity.y, 0); // no gravity, and no sinking
      if (k >= 1) this.startRise(ctx);
    } else if (this.phase === 'rise') {
      if (this.phaseTime >= t.ascendDuration) this.startRecovery();
      else this.rise(ctx, dt);
    }
    if (this.phase === 'recovery') this.recover(ctx, dt);
    this.startY = ctx.position.y;
    this.plannedUp = this.phase === 'rise' ? ctx.velocity.y * dt : 0;
  }

  postMove(ctx: MotorContext): void {
    if (this.phase === 'rise' && this.plannedUp > 1e-6 &&
      ctx.position.y - this.startY < this.plannedUp * CEILING_SHARE) {
      ctx.velocity.y = 0; // something overhead: stop cleanly
      this.startRecovery();
      return;
    }
    if (this.phase === 'recovery' && ctx.ground.grounded && ctx.velocity.y <= 0) {
      ctx.transition('air'); // the air state lands him
    }
  }

  exit(): void {
    this.endRequested = false;
  }

  pose(): PoseId {
    return this.phase === 'startup' ? 'jchrist.ascendGather'
      : this.phase === 'rise' ? 'jchrist.ascendY' : 'jchrist.ascendRecover';
  }

  /** Through the current phase, 0..1. */
  progress(): number {
    const t = this.tuning;
    const length = this.phase === 'startup' ? t.ascendStartup
      : this.phase === 'rise' ? t.ascendDuration : t.ascendRecovery;
    return length > 0 ? Math.min(1, this.phaseTime / length) : 1;
  }

  private startRise(ctx: MotorContext): void {
    this.phase = 'rise';
    this.phaseTime = 0;
    ctx.velocity.y = Math.max(ctx.velocity.y, this.tuning.ascendLaunchSpeed);
    this.riseDriftCap = Math.max(this.tuning.ascendDriftMax, Math.hypot(ctx.velocity.x, ctx.velocity.z));
  }

  private startRecovery(): void {
    this.phase = 'recovery';
    this.phaseTime = 0;
  }

  private rise(ctx: MotorContext, dt: number): void {
    const t = this.tuning;
    ctx.velocity.y = moveToward(ctx.velocity.y, t.ascendRiseSpeed, t.ascendRiseAccel * dt);
    const { wishDir, wishMag } = ctx.intents;
    ctx.velocity.x += wishDir.x * wishMag * t.ascendDrift * dt;
    ctx.velocity.z += wishDir.z * wishMag * t.ascendDrift * dt;
    const speed = Math.hypot(ctx.velocity.x, ctx.velocity.z);
    if (speed > this.riseDriftCap) {
      ctx.velocity.x *= this.riseDriftCap / speed;
      ctx.velocity.z *= this.riseDriftCap / speed;
    }
  }

  /** Gravity eases back in, and air control is normal. */
  private recover(ctx: MotorContext, dt: number): void {
    const t = this.tuning;
    const { ground: g, air: a } = ctx.tuning;
    const share = t.ascendRecovery > 0 ? Math.min(1, this.phaseTime / t.ascendRecovery) : 1;
    ctx.velocity.y = Math.max(ctx.velocity.y - a.gravity * share * dt, -a.maxFallSpeed);
    const p = this.loco;
    p.maxSpeed = ctx.intents.sprintHeld ? g.sprintSpeed : g.runSpeed;
    p.accel = p.reverseDecel = a.airAccel;
    p.noInputDecel = 0;
    p.turnGrip = g.groundTurnGrip * a.airControl;
    p.overspeedFriction = a.airFriction;
    p.reverseAngleDeg = g.reverseAngle;
    locomote(ctx.velocity, ctx.intents.wishDir, ctx.intents.wishMag, p, dt);
    // A jump or an air roll ends it early: the air state takes the press from the buffer.
    const wantsJump = ctx.airJumpsLeft > 0 && ctx.intents.peek('jump', a.jumpBufferTime);
    const wantsRoll = ctx.airRollsLeft > 0 && ctx.canEnter('airRoll') &&
      ctx.intents.peek('dodge', ctx.tuning.input.actionBufferTime);
    if (share >= 1 || wantsJump || wantsRoll) ctx.transition('air');
  }
}
