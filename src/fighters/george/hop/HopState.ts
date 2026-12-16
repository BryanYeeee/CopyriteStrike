// george.hop: a grounded gait with a sim hop clock (docs/characters/george-pig.md §4.2). The
// capsule stays on the ground; the clock divides travel into hops, and the presenter draws each
// hop's arc. Landings are sim events at sim positions. It never touches air jumps or air rolls.
// Toward a lead-thrown puddle (§6) a hop is stretched or shrunk and steered, never teleported.
import type { Vector3 } from 'three';
import { clamp } from '../../../core/math';
import { createLocoParams, locomote } from '../../../movement/locomotion';
import type { MotorContext, MovementState, PoseId } from '../../../movement/types';
import {
  horizontalSpeed, leaveGround, rotateFacingToward, tryGroundJump, tryRoll, trySlide,
} from '../../../movement/states/common';
import type { Profile } from '../../../physics/CharacterBody';
import { flexedRemaining } from '../mud/mudHop';
import type { MudHopTuning } from '../mud/tuning';
import type { HopTuning } from './tuning';

export const HOP_STATE = 'george.hop';
export const HOP_ABILITY = 'george.hop';

/** A puddle the next hop may be steered into. */
export interface HopTarget {
  x: number;
  y: number;
  z: number;
  /** The patch's serial, so a recycled slot is never mistaken for it. */
  id: number;
}

/** The best puddle ahead of `heading` (horizontal, unit), or null. The answer may be reused. */
export type HopTargets = (ctx: MotorContext, heading: Vector3) => HopTarget | null;

export const NO_HOP_TARGETS: HopTargets = () => null;

const DEG = Math.PI / 180;

export class HopState implements MovementState {
  readonly id = HOP_STATE;
  readonly snapToGround = true;
  readonly collisionResponse = 'project';
  /** Through the current hop, 0..1. */
  phase = 0;
  /** Landings since the gait began. */
  hops = 0;
  /** The puddle this hop is steered toward, while one is held. */
  readonly target: HopTarget = { x: 0, y: 0, z: 0, id: 0 };
  hasTarget = false;
  /** How much faster than nominal the clock runs, while steering into a puddle. */
  rateScale = 1;
  /** Dropped for the rest of this hop (steered away). */
  private dropped = false;
  private readonly loco = createLocoParams();

  constructor(
    private readonly tuning: HopTuning,
    private readonly mud: MudHopTuning,
    private readonly targets: HopTargets = NO_HOP_TARGETS,
  ) {}

  /** Seconds of a nominal hop. */
  get hopTime(): number {
    return 1 / this.tuning.hopRate;
  }

  /** Seconds left in this hop at the nominal rate. */
  get nominalRemaining(): number {
    return (1 - this.phase) * this.hopTime;
  }

  profile(): Profile {
    return 'standing';
  }

  enter(ctx: MotorContext): void {
    this.phase = 0;
    this.hops = 0;
    this.endHop();
    ctx.velocity.y = 0;
  }

  update(ctx: MotorContext, dt: number): void {
    if (tryGroundJump(ctx) || tryRoll(ctx) || trySlide(ctx)) return;
    const { sprintHeld, wishDir, wishMag } = ctx.intents;
    if (!sprintHeld || wishMag <= 0) {
      ctx.transition('ground'); // the presenter lands the arc quickly
      return;
    }

    const g = ctx.tuning.ground;
    const t = this.tuning;
    const p = this.loco;
    p.maxSpeed = g.sprintSpeed;
    p.accel = horizontalSpeed(ctx.velocity) < g.runSpeed ? g.groundAccel : g.sprintAccel;
    p.noInputDecel = p.reverseDecel = g.groundDecel;
    p.turnGrip = t.hopTurnGrip;
    p.overspeedFriction = t.hopFriction;
    p.reverseAngleDeg = g.reverseAngle;
    locomote(ctx.velocity, wishDir, wishMag, p, dt);
    ctx.velocity.y = 0;
    rotateFacingToward(ctx, wishDir, g.rotationSpeed, dt);

    this.rateScale = this.aimAtPuddle(ctx, wishDir, dt);
    this.phase += t.hopRate * this.rateScale * dt;
    while (this.phase >= 1) {
      this.phase -= 1;
      this.hops++;
      this.endHop();
      const { x, y, z } = ctx.position;
      ctx.emit('ability:used', { ability: HOP_ABILITY, variant: 'land', x, y, z });
    }
  }

  postMove(ctx: MotorContext): void {
    // Running off a ledge keeps coyote time, though this isn't `ground`.
    if (!ctx.ground.grounded) leaveGround(ctx, { coyote: true });
  }

  exit(): void {
    this.endHop();
  }

  pose(): PoseId {
    return 'george.hop';
  }

  progress(): number {
    return this.phase;
  }

  private endHop(): void {
    this.hasTarget = false;
    this.dropped = false;
    this.rateScale = 1;
  }

  /**
   * Acquires, keeps or drops a puddle, then returns the clock's rate scale: the rest of the hop
   * takes the time to reach it, within the flex, and the velocity is bent toward it.
   */
  private aimAtPuddle(ctx: MotorContext, wishDir: Vector3, dt: number): number {
    const m = this.mud;
    if (!this.hasTarget && !this.dropped && this.phase <= m.mudHopAcquire) {
      const found = this.targets(ctx, wishDir);
      if (found) {
        Object.assign(this.target, found);
        this.hasTarget = true;
      }
    }
    if (!this.hasTarget) return 1;

    const dx = this.target.x - ctx.position.x;
    const dz = this.target.z - ctx.position.z;
    const d = Math.hypot(dx, dz);
    if (d < 0.01) return 1;
    const ux = dx / d;
    const uz = dz / d;
    if (wishDir.x * ux + wishDir.z * uz < Math.cos(m.mudHopBreakAngle * DEG)) {
      this.hasTarget = false;
      this.dropped = true; // steered away: not again until the next hop
      return 1;
    }

    const nominal = this.nominalRemaining;
    const speed = horizontalSpeed(ctx.velocity);
    const remaining = flexedRemaining(d, speed, nominal, m.mudHopFlex);
    this.steer(ctx, ux, uz, dt);
    return remaining > 1e-4 ? clamp(nominal / remaining, 0.25, 4) : 1;
  }

  /** Bends the velocity toward (ux, uz) by at most `mudHopAssist`, keeping its speed. */
  private steer(ctx: MotorContext, ux: number, uz: number, dt: number): void {
    const v = ctx.velocity;
    const speed = horizontalSpeed(v);
    if (speed < 0.5) return;
    const vx = v.x / speed;
    const vz = v.z / speed;
    const along = ux * vx + uz * vz;
    const sx = ux - vx * along;
    const sz = uz - vz * along;
    const side = Math.hypot(sx, sz);
    if (side < 1e-4) return;
    const change = Math.min(this.mud.mudHopAssist * dt, side * speed);
    v.x += (sx / side) * change;
    v.z += (sz / side) * change;
    const now = Math.hypot(v.x, v.z);
    v.x *= speed / now;
    v.z *= speed / now;
  }
}
