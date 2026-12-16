// Airborne: gravity, coyote, air jumps, air control and landing (docs/movement-system.md §8).
import { Vector3 } from 'three';
import { SIM_DT } from '../../core/constants';
import type { Profile } from '../../physics/CharacterBody';
import { createLocoParams, locomote } from '../locomotion';
import type { MotorContext, MovementState, PoseId } from '../types';
import {
  facingDirection, horizontalSpeed, tryRoll, trySlide, yawFromDirection,
} from './common';

const _facing = new Vector3();
const _flip = new Vector3();

/** The flip nearest to `dir`, relative to the way the body faces. */
function flipName(dir: Vector3, facing: Vector3): 'front' | 'back' | 'left' | 'right' {
  const ahead = dir.x * facing.x + dir.z * facing.z;
  const right = -dir.x * facing.z + dir.z * facing.x;
  if (Math.abs(ahead) >= Math.abs(right)) return ahead >= 0 ? 'front' : 'back';
  return right > 0 ? 'right' : 'left';
}

/** What `transition('air', …)` may carry. */
export interface AirEntry {
  /** A ground jump already set the rise. Arms the jump cut. */
  jumped?: boolean;
  /** Pushed up or away by something else: no coyote, no jump cut. */
  launched?: boolean;
  /** An ability took over vertical movement and suppressed coyote time. */
  powered?: boolean;
  /** Arms coyote whatever state this came from (running off a ledge from a custom gait). */
  coyote?: boolean;
}

export class AirState implements MovementState {
  readonly id = 'air';
  readonly snapToGround = false;
  readonly collisionResponse = 'project';
  readonly hints = { sprintDodge: 'Air roll' };
  /** Releasing jump only cuts ground, slide, coyote and buffered jumps. */
  private jumpCutEligible = false;
  private coyoteArmed = false;
  private airJumpedAt = -Infinity;
  private readonly loco = createLocoParams();

  profile(): Profile {
    return 'standing';
  }

  /** Seconds of coyote time left, or 0. */
  coyoteLeft(ctx: MotorContext): number {
    if (!this.coyoteArmed) return 0;
    return Math.max(0, ctx.tuning.air.coyoteTime - ctx.ground.timeSinceGrounded);
  }

  enter(ctx: MotorContext, from: string, payload?: unknown): void {
    const p = payload as AirEntry | undefined;
    const jumped = p?.jumped === true;
    // A launch (recoil, a dash) moves on this tick like a jump, but earns no free jump after it
    // and is never cut short by letting go of Space.
    const launched = jumped || p?.launched === true;
    this.jumpCutEligible = jumped;
    this.coyoteArmed = !jumped && !p?.powered &&
      (p?.coyote === true || (!launched && (from === 'ground' || from === 'slide')));
    this.airJumpedAt = -Infinity;
    // First half of the leapfrog for a jump or launch that moves on this same tick.
    if (launched) this.halfGravity(ctx, SIM_DT / 2);
  }

  update(ctx: MotorContext, dt: number): void {
    this.tryJump(ctx);
    if (this.tryAirRoll(ctx)) return;
    this.move(ctx, dt);
    this.halfGravity(ctx, dt / 2);
  }

  postMove(ctx: MotorContext, dt: number): void {
    // Gravity is split around the move, so apex heights match v²/2g exactly.
    this.halfGravity(ctx, dt / 2);
    if (ctx.ground.grounded && ctx.velocity.y <= 0) this.land(ctx);
  }

  exit(): void {
    this.coyoteArmed = false;
  }

  pose(ctx: MotorContext): PoseId {
    if (ctx.simTime - this.airJumpedAt < ctx.tuning.air.flipDuration) return 'doubleJump';
    return ctx.velocity.y > 0 ? 'jump' : 'fall';
  }

  private halfGravity(ctx: MotorContext, time: number): void {
    const a = ctx.tuning.air;
    const v = ctx.velocity;
    if (v.y <= 0) this.jumpCutEligible = false;
    const multiplier =
      v.y < 0 ? a.fallGravityMultiplier
      : this.jumpCutEligible && !ctx.intents.jumpHeld ? a.jumpCutGravityMultiplier
      : 1;
    v.y = Math.max(v.y - a.gravity * multiplier * (this.jumpCutEligible ? a.groundJumpRiseGravity : 1) * time, -a.maxFallSpeed);
  }

  private tryJump(ctx: MotorContext): void {
    const a = ctx.tuning.air;
    const coyote = this.coyoteLeft(ctx) > 0;
    if (!coyote && (ctx.airJumpsLeft <= 0 || ctx.tuning.holdAirJumps)) return; // stays buffered for the landing
    if (!ctx.intents.consume('jump', a.jumpBufferTime)) return;

    if (coyote) {
      this.jumpFromGround(ctx, 'coyote');
      return;
    }
    this.airJump(ctx);
  }

  /** With no rolls left the press stays buffered, for a roll on landing. */
  private tryAirRoll(ctx: MotorContext): boolean {
    if (!ctx.canEnter('airRoll')) return false;
    if (!ctx.intents.consume('dodge', ctx.tuning.input.actionBufferTime)) return false;
    ctx.transition('airRoll');
    return true;
  }

  private jumpFromGround(ctx: MotorContext, kind: 'coyote' | 'buffered'): void {
    ctx.velocity.y = ctx.tuning.air.jumpVelocity;
    this.jumpCutEligible = true;
    this.coyoteArmed = false;
    ctx.emit('movement:jumped', { kind });
  }

  private airJump(ctx: MotorContext): void {
    const a = ctx.tuning.air;
    const { wishDir, wishMag } = ctx.intents;
    const v = ctx.velocity;
    // Face where you look; flip the way you push.
    const look = ctx.intents.cameraForward;
    ctx.facingYaw = yawFromDirection(look.x, look.z);
    facingDirection(ctx.facingYaw, _facing);
    _flip.copy(wishMag > 0 ? wishDir : _facing);

    v.y = a.airJumpVelocity; // set, not added
    if (wishMag > 0) {
      const speed = horizontalSpeed(v);
      v.x += (wishDir.x * speed - v.x) * a.airJumpRedirect + wishDir.x * a.airJumpBoost;
      v.z += (wishDir.z * speed - v.z) * a.airJumpRedirect + wishDir.z * a.airJumpBoost;
    }
    this.jumpCutEligible = false;
    this.coyoteArmed = false;
    this.airJumpedAt = ctx.simTime;
    ctx.airJumpsLeft--;
    ctx.emit('movement:airJumped', {
      flip: flipName(_flip, _facing), dir: { x: _flip.x, z: _flip.z },
    });
  }

  private move(ctx: MotorContext, dt: number): void {
    const { ground: g, air: a } = ctx.tuning;
    const p = this.loco;
    p.maxSpeed = (ctx.intents.sprintHeld ? g.sprintSpeed : g.runSpeed) * ctx.moveSpeedScale;
    p.accel = p.reverseDecel = a.airAccel;
    p.noInputDecel = 0;
    p.turnGrip = g.groundTurnGrip * a.airControl;
    p.overspeedFriction = a.airFriction;
    p.reverseAngleDeg = g.reverseAngle;
    locomote(ctx.velocity, ctx.intents.wishDir, ctx.intents.wishMag, p, dt);
    // Facing stays locked in the air.
  }

  private land(ctx: MotorContext): void {
    const impactSpeed = Math.max(0, -ctx.velocity.y, ctx.ground.impactSpeed);
    ctx.emit('movement:landed', { impactSpeed });
    ctx.velocity.y = 0;
    ctx.airJumpsLeft = ctx.tuning.air.maxAirJumps;
    ctx.airRollsLeft = ctx.tuning.roll.maxAirRolls;

    if (ctx.intents.consume('jump', ctx.tuning.air.jumpBufferTime)) {
      this.jumpFromGround(ctx, 'buffered');
      return;
    }
    const { slideHeld } = ctx.intents;
    if (slideHeld && ctx.tuning.slide.slideOnLand && this.landingSlide(ctx)) return;
    if (trySlide(ctx) || tryRoll(ctx)) return;
    ctx.transition('ground');
  }

  private landingSlide(ctx: MotorContext): boolean {
    if (horizontalSpeed(ctx.velocity) < ctx.tuning.slide.slideMinEntrySpeed) return false;
    if (!ctx.canEnter('slide')) return false;
    ctx.intents.consume('slide', ctx.tuning.input.actionBufferTime); // used up by this slide
    ctx.transition('slide');
    return true;
  }
}
