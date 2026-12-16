// george.hop: a grounded gait with a sim hop clock (docs/characters/george-pig.md §4.2). The
// capsule stays on the ground; the clock divides travel into hops, and the presenter draws each
// hop's arc. Landings are sim events at sim positions. It never touches air jumps or air rolls.
import { createLocoParams, locomote } from '../../../movement/locomotion';
import type { MotorContext, MovementState, PoseId } from '../../../movement/types';
import {
  horizontalSpeed, leaveGround, rotateFacingToward, tryGroundJump, tryRoll, trySlide,
} from '../../../movement/states/common';
import type { Profile } from '../../../physics/CharacterBody';
import type { HopTuning } from './tuning';

export const HOP_STATE = 'george.hop';
export const HOP_ABILITY = 'george.hop';

/** A puddle the next hop may be steered into (filled in by the mud-hop). */
export interface HopTarget {
  readonly x: number;
  readonly z: number;
}

/** Asks where this hop should land. Nothing answers yet. */
export type HopTargets = (ctx: MotorContext, phase: number) => HopTarget | null;

export const NO_HOP_TARGETS: HopTargets = () => null;

export class HopState implements MovementState {
  readonly id = HOP_STATE;
  readonly snapToGround = true;
  readonly collisionResponse = 'project';
  /** Through the current hop, 0..1. */
  phase = 0;
  /** Landings since the gait began. */
  hops = 0;
  /** The puddle this hop is steered toward, if any. */
  target: HopTarget | null = null;
  private readonly loco = createLocoParams();

  constructor(
    private readonly tuning: HopTuning,
    private readonly targets: HopTargets = NO_HOP_TARGETS,
  ) {}

  profile(): Profile {
    return 'standing';
  }

  enter(ctx: MotorContext): void {
    this.phase = 0;
    this.hops = 0;
    this.target = null;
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

    this.target = this.targets(ctx, this.phase);
    this.phase += t.hopRate * dt;
    while (this.phase >= 1) {
      this.phase -= 1;
      this.hops++;
      const { x, y, z } = ctx.position;
      ctx.emit('ability:used', { ability: HOP_ABILITY, variant: 'land', x, y, z });
    }
  }

  postMove(ctx: MotorContext): void {
    // Running off a ledge keeps coyote time, though this isn't `ground`.
    if (!ctx.ground.grounded) leaveGround(ctx, { coyote: true });
  }

  exit(): void {
    this.target = null;
  }

  pose(): PoseId {
    return 'george.hop';
  }

  progress(): number {
    return this.phase;
  }
}
