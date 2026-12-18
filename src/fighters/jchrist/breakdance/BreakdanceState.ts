// jchrist.breakdance: the body spins while 3 is held (docs/characters/j-christ.md §7).
// On the floor it is the windmill; in the air, a T-pose spin that lands straight into the
// windmill. One running angle spans the phases, so pages and the pose never jump.
// Ignores jump, dodge and slide; WASD only drifts him. Presses are left in the buffer, so a
// jump still fires the moment control returns.
import { Vector3 } from 'three';
import { locomote, createLocoParams } from '../../../movement/locomotion';
import type { MotorContext, MovementState, PoseId } from '../../../movement/types';
import type { Profile } from '../../../physics/CharacterBody';
import type { BreakdanceTuning } from './tuning';

export const BREAKDANCE_STATE = 'jchrist.breakdance';
export type BreakdancePhase = 'air' | 'spin' | 'recover';

const TAU = Math.PI * 2;
const _target = new Vector3();
const _delta = new Vector3();

export class BreakdanceState implements MovementState {
  readonly id = BREAKDANCE_STATE;
  readonly collisionResponse = 'project';
  readonly hints = { sprintDodge: 'Locked', slide: 'Locked' };
  phase: BreakdancePhase = 'spin';
  /** The body's spin about the vertical (rad), running across air and floor, and its rate (rad/s). */
  angle = 0;
  rate = 0;
  private phaseTime = 0;
  private releaseRequested = false;
  private readonly loco = createLocoParams();

  constructor(private readonly tuning: BreakdanceTuning) {}

  /** Stuck to the floor on it; free in the air. */
  get snapToGround(): boolean {
    return this.phase !== 'air';
  }

  profile(): Profile {
    return this.phase === 'air' ? 'standing' : 'low';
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
    this.phase = ctx.ground.grounded ? 'spin' : 'air';
    this.phaseTime = 0;
    this.angle = 0;
    this.releaseRequested = false;
    if (this.phase === 'spin') ctx.velocity.y = 0;
  }

  update(ctx: MotorContext, dt: number): void {
    const t = this.tuning;
    this.phaseTime += dt;
    if (this.releaseRequested && this.phase === 'air') {
      ctx.transition('air'); // let go in the air: falls on from here
      return;
    }
    if (this.phase === 'spin' && this.releaseRequested) {
      this.phase = 'recover';
      this.phaseTime = 0;
    }
    if (this.phase === 'recover' && this.phaseTime >= t.breakdanceRecovery) {
      ctx.transition('ground');
      return;
    }
    this.rate = (this.phase === 'air' ? t.airSpinRate : t.windmillRate) * TAU;
    this.angle += this.rate * dt;
    if (this.phase === 'air') this.fall(ctx, dt);
    else this.drift(ctx, dt);
  }

  postMove(ctx: MotorContext): void {
    if (this.phase === 'air') {
      if (ctx.ground.grounded && ctx.velocity.y <= 0) this.land(ctx);
      return;
    }
    if (ctx.ground.grounded) return;
    // Walked off an edge: a windmill carries on as the air spin, getting up gives way to falling.
    ctx.velocity.y = Math.max(0, ctx.measuredVy);
    if (this.phase === 'recover') ctx.transition('air');
    else this.phase = 'air';
  }

  exit(): void {
    this.releaseRequested = false;
  }

  pose(): PoseId {
    return this.phase === 'air' ? 'jchrist.breakdanceAir'
      : this.phase === 'spin' ? 'jchrist.breakdance' : 'jchrist.breakdanceUp';
  }

  /** Through getting up, 0..1. */
  progress(): number {
    const length = this.tuning.breakdanceRecovery;
    return this.phase === 'recover' && length > 0 ? Math.min(1, this.phaseTime / length) : 0;
  }

  /** Normal air control, and gravity scaled down. */
  private fall(ctx: MotorContext, dt: number): void {
    const { ground: g, air: a } = ctx.tuning;
    const p = this.loco;
    p.maxSpeed = g.runSpeed * ctx.moveSpeedScale;
    p.accel = p.reverseDecel = a.airAccel;
    p.noInputDecel = 0;
    p.turnGrip = g.groundTurnGrip * a.airControl;
    p.overspeedFriction = a.airFriction;
    p.reverseAngleDeg = g.reverseAngle;
    locomote(ctx.velocity, ctx.intents.wishDir, ctx.intents.wishMag, p, dt);
    ctx.velocity.y = Math.max(ctx.velocity.y - a.gravity * this.tuning.airSpinGravity * dt, -a.maxFallSpeed);
  }

  /** Down: straight into the windmill, the angle carried over. */
  private land(ctx: MotorContext): void {
    ctx.emit('movement:landed', { impactSpeed: Math.max(0, -ctx.velocity.y, ctx.ground.impactSpeed) });
    ctx.velocity.y = 0;
    ctx.airJumpsLeft = ctx.tuning.air.maxAirJumps;
    ctx.airRollsLeft = ctx.tuning.roll.maxAirRolls;
    this.phase = 'spin';
    this.phaseTime = 0;
  }

  /** On the floor: drift toward the stick at a slow speed; getting up, no drift at all. */
  private drift(ctx: MotorContext, dt: number): void {
    const { wishDir, wishMag } = ctx.intents;
    const speed = this.phase === 'spin' ? this.tuning.breakdanceMoveSpeed * wishMag : 0;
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
}
