// george.dash: flip (or puff), jet, recovery (docs/characters/george-pig.md §9). It owns the
// body's movement, so it ignores jump, dodge and slide, and can't be interrupted until the
// recovery. The contact test is the ability's: this state only says where it is going.
import { Vector3 } from 'three';
import { createLocoParams, locomote } from '../../../movement/locomotion';
import { horizontalSpeed, yawFromDirection } from '../../../movement/states/common';
import type { MotorContext, MovementState, PoseId } from '../../../movement/types';
import type { Profile } from '../../../physics/CharacterBody';
import { clampedForward, jetSpeed, steerToward } from './dashMath';
import type { DashTuning } from './tuning';

export const DASH_STATE = 'george.dash';
export type DashPhase = 'flip' | 'puff' | 'jet' | 'recovery';

/** Asked each jet tick: did the body hit someone on its way along `dir`? */
export type DashContact = (ctx: MotorContext, dir: Vector3) => boolean;

const DEG = Math.PI / 180;
/** Where each phase sits in `progress()`, for the pose. */
const FLIP_END = 0.3;
const JET_END = 0.8;
const _target = new Vector3();

export class DashState implements MovementState {
  readonly id = DASH_STATE;
  readonly snapToGround = false;
  readonly collisionResponse = 'project';
  readonly hints = { sprintDodge: 'Locked', slide: 'Locked' };
  phase: DashPhase = 'flip';
  readonly dir = new Vector3(0, 0, -1);
  fromGround = false;
  /** Seconds into the phase. */
  private phaseTime = 0;
  private startSpeed = 0;
  private readonly loco = createLocoParams();

  constructor(
    private readonly tuning: DashTuning,
    private readonly contact: DashContact,
    private readonly dino: () => { speed: number; time: number } = () => ({ speed: 1, time: 1 }),
  ) {}

  profile(): Profile {
    return this.phase === 'recovery' ? 'standing' : 'low';
  }

  canBeInterrupted(): boolean {
    return this.phase === 'recovery';
  }

  enter(ctx: MotorContext): void {
    this.fromGround = ctx.ground.grounded;
    this.begin(this.fromGround ? 'flip' : 'puff');
    if (this.fromGround) ctx.velocity.y = this.tuning.dashFlipHop;
    else ctx.velocity.y = Math.max(ctx.velocity.y, 0);
    ctx.emit('ability:used', { ability: 'george.dash', variant: this.fromGround ? 'flip' : 'puff' });
  }

  update(ctx: MotorContext, dt: number): void {
    this.phaseTime += dt;
    switch (this.phase) {
      case 'flip': this.flip(ctx, dt); break;
      case 'puff': this.puff(ctx); break;
      case 'jet': this.jet(ctx, dt); break;
      default: this.recovery(ctx, dt);
    }
  }

  postMove(ctx: MotorContext): void {
    const grounded = ctx.ground.grounded && ctx.velocity.y <= 0;
    if (this.phase === 'jet') {
      // The jet's end is a wall bonk, or the floor.
      if (this.bonk(ctx)) return;
      if (grounded && this.dir.y <= 0) this.bellySlide(ctx);
    } else if (this.phase === 'recovery' && grounded) {
      this.land(ctx);
    }
  }

  exit(): void {
    this.phase = 'flip';
  }

  pose(): PoseId {
    return DASH_STATE;
  }

  progress(): number {
    const t = this.tuning;
    switch (this.phase) {
      case 'flip': return Math.min(1, this.phaseTime / t.dashStartup) * FLIP_END;
      case 'puff': return 0;
      case 'jet': return FLIP_END + Math.min(1, this.phaseTime / this.jetTime()) * (JET_END - FLIP_END);
      default: return JET_END + Math.min(1, this.phaseTime / Math.max(1e-3, t.dashRecovery)) * (1 - JET_END);
    }
  }

  private jetTime(): number {
    return this.tuning.dashDuration * this.dino().time;
  }

  private begin(phase: DashPhase): void {
    this.phase = phase;
    this.phaseTime = 0;
  }

  private flip(ctx: MotorContext, dt: number): void {
    const t = this.tuning;
    // Horizontal speed eases to `dashKeepHorizontal` of itself by the end of the flip.
    const keep = Math.pow(Math.max(t.dashKeepHorizontal, 1e-4), dt / t.dashStartup);
    ctx.velocity.x *= keep;
    ctx.velocity.z *= keep;
    ctx.velocity.y -= ctx.tuning.air.gravity * dt;
    if (this.phaseTime >= t.dashStartup) {
      ctx.velocity.y = t.dashBounce; // the belly bounce
      this.startJet(ctx);
    }
  }

  private puff(ctx: MotorContext): void {
    ctx.velocity.y = Math.max(ctx.velocity.y, 0);
    if (this.phaseTime >= this.tuning.dashAirStartup) this.startJet(ctx);
  }

  private startJet(ctx: MotorContext): void {
    const t = this.tuning;
    clampedForward(ctx.intents.cameraForward, t.dashPitchMin * DEG, t.dashPitchMax * DEG, this.dir);
    this.startSpeed = (this.fromGround ? t.dashSpeed : t.dashAirSpeed) * this.dino().speed;
    this.begin('jet');
    ctx.velocity.copy(this.dir).multiplyScalar(this.startSpeed);
    ctx.facingYaw = yawFromDirection(this.dir.x, this.dir.z);
    ctx.emit('ability:used', { ability: 'george.dash', variant: 'jet' });
  }

  private jet(ctx: MotorContext, dt: number): void {
    const t = this.tuning;
    const time = this.jetTime();
    clampedForward(ctx.intents.cameraForward, t.dashPitchMin * DEG, t.dashPitchMax * DEG, _target);
    steerToward(this.dir, _target, t.dashSteer * DEG * dt);
    const end = t.dashEndSpeed * this.dino().speed;
    const speed = jetSpeed(this.startSpeed, end, this.phaseTime, time);
    ctx.velocity.copy(this.dir).multiplyScalar(speed);
    ctx.velocity.y -= ctx.tuning.air.gravity * t.dashGravityScale * this.phaseTime;
    ctx.facingYaw = yawFromDirection(this.dir.x, this.dir.z);

    if (this.contact(ctx, this.dir)) {
      // A rebound: backward and up, then recovery.
      ctx.velocity.set(-this.dir.x * t.dashRebound, t.dashRebound, -this.dir.z * t.dashRebound);
      this.begin('recovery');
    } else if (this.phaseTime >= time) {
      this.begin('recovery');
    }
  }

  private bonk(ctx: MotorContext): boolean {
    const wall = ctx.wall;
    if (!wall.touching || wall.timeSinceTouch > 1e-3) return false;
    if (wall.normal.x * this.dir.x + wall.normal.z * this.dir.z >= -0.5) return false;
    ctx.velocity.set(wall.normal.x * 4, 3, wall.normal.z * 4);
    this.begin('recovery');
    return true;
  }

  private recovery(ctx: MotorContext, dt: number): void {
    const { ground: g, air: a } = ctx.tuning;
    ctx.velocity.y -= a.gravity * dt;
    const p = this.loco;
    p.maxSpeed = Math.max(g.sprintSpeed, horizontalSpeed(ctx.velocity));
    p.accel = p.reverseDecel = a.airAccel * 0.5;
    p.noInputDecel = 0;
    p.turnGrip = g.groundTurnGrip * a.airControl * 0.5;
    p.overspeedFriction = a.airFriction;
    p.reverseAngleDeg = g.reverseAngle;
    locomote(ctx.velocity, ctx.intents.wishDir, ctx.intents.wishMag, p, dt);
    // A jump or an air roll ends it early: the air state takes the buffered press.
    if (ctx.intents.peek('jump', ctx.tuning.air.jumpBufferTime) || ctx.intents.peek('dodge', ctx.tuning.input.actionBufferTime)) {
      ctx.transition('air');
    } else if (this.phaseTime >= this.tuning.dashRecovery) {
      ctx.transition('air');
    }
  }

  /** The jet met the floor: a belly slide. The slide skips the air state's landing, so refill. */
  private bellySlide(ctx: MotorContext): void {
    this.refill(ctx);
    ctx.velocity.y = 0;
    if (ctx.canEnter('slide')) ctx.transition('slide');
    else ctx.transition('ground');
  }

  private land(ctx: MotorContext): void {
    this.refill(ctx);
    ctx.velocity.y = 0;
    ctx.transition('ground');
  }

  private refill(ctx: MotorContext): void {
    ctx.emit('movement:landed', { impactSpeed: Math.max(0, -ctx.ground.impactSpeed) });
    ctx.airJumpsLeft = ctx.tuning.air.maxAirJumps;
    ctx.airRollsLeft = ctx.tuning.roll.maxAirRolls;
  }
}
