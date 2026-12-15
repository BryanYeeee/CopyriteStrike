// A one-sided rope constraint inside the normal motor pipeline (docs/movement-system.md §13).
import { Vector3 } from 'three';
import { moveToward } from '../../../core/math';
import type { Profile } from '../../../physics/CharacterBody';
import { rotateFacingToward } from '../../../movement/states/common';
import type { MotorContext, MovementState, PoseId } from '../../../movement/types';
import type { Anchor } from '../../../world/AnchorRegistry';
import type { WebSwingTuning } from './tuning';
import { ZIP_ID } from './ZipState';

export const SWING_ID = 'spidass.webSwing';

export interface SwingRequest {
  anchor: Anchor | null;
  /** Longest rope whose arc still clears the floor below (m). */
  maxLength: number;
}

const UP = new Vector3(0, 1, 0);
const _origin = new Vector3();
const _next = new Vector3();
const _rope = new Vector3();
const _dir = new Vector3();

export class SwingState implements MovementState {
  readonly id = SWING_ID;
  readonly snapToGround = false;
  readonly collisionResponse = 'displacement';
  /** The button, set by the ability each tick. */
  held = false;
  /** Set on landing: the button must be let go before it attaches again. */
  needsRepress = false;
  anchor: Anchor | null = null;
  /** Current rope length (m). */
  length = 0;
  private attachLength = 0;
  private clearLength = Infinity;
  private groundedTime = 0;
  private lastRelease = -Infinity;

  constructor(
    private readonly tuning: WebSwingTuning,
    /** Height of the rope origin above the feet. */
    private readonly originHeight: number,
  ) {}

  /** The rope length the reel is working toward. */
  get targetLength(): number {
    const { tetherMinLength, tetherMaxLength, tetherLengthFactor } = this.tuning;
    const reeled = Math.min(this.attachLength * tetherLengthFactor, tetherMaxLength, this.clearLength);
    return Math.max(tetherMinLength, reeled);
  }

  profile(): Profile {
    return 'standing';
  }

  canEnter(ctx: MotorContext): boolean {
    return !ctx.headBlocked && ctx.simTime - this.lastRelease >= this.tuning.reattachCooldown - 1e-9;
  }

  enter(ctx: MotorContext, _from: string, payload?: unknown): void {
    const t = this.tuning;
    const request = payload as SwingRequest;
    const anchor = request.anchor!;
    this.clearLength = request.maxLength;
    this.anchor = anchor;
    anchor.use = 'swing';
    this.groundedTime = 0;
    this.origin(ctx, _origin);
    _rope.copy(_origin).sub(anchor.position);
    this.length = this.attachLength = _rope.length();
    _rope.normalize();

    // Kick along the arc: the way we're already going, or the way we're looking.
    const v = ctx.velocity;
    _dir.copy(v).addScaledVector(_rope, -v.dot(_rope));
    if (_dir.length() <= 0.5) {
      const look = ctx.intents.cameraForward;
      _dir.copy(look).addScaledVector(_rope, -look.dot(_rope));
    }
    if (_dir.lengthSq() > 1e-6) v.addScaledVector(_dir.normalize(), t.attachBoost);
    // On foot the rope is slack until well past the anchor, so hop to get the arc started.
    if (ctx.ground.grounded) v.y = Math.max(v.y, t.groundLiftVelocity);

    if (t.refundAirJumps) {
      ctx.airJumpsLeft = ctx.tuning.air.maxAirJumps;
      ctx.airRollsLeft = ctx.tuning.roll.maxAirRolls;
    }
    ctx.attachPoint = anchor.position;
    ctx.emit('ability:attached', { ability: SWING_ID, anchorId: anchor.id, speed: v.length() });
  }

  update(ctx: MotorContext, dt: number): void {
    const t = this.tuning;
    const v = ctx.velocity;
    if (!this.held) {
      this.turnTowardLook(ctx);
      v.multiplyScalar(t.releaseVelocityMultiplier);
      v.y += t.releaseUpBoost;
      ctx.transition('air');
      return;
    }
    const anchor = this.anchor!.position;
    this.length = moveToward(this.length, this.targetLength, t.reelSpeed * dt);
    v.y -= t.swingGravity * dt;

    this.origin(ctx, _origin);
    _rope.copy(_origin).sub(anchor).normalize();
    if (this.anchor!.priority) {
      // The keys fly the drone, not the swing: swallow their presses and just hang.
      const window = ctx.tuning.air.jumpBufferTime;
      ctx.intents.consume('jump', window);
      ctx.intents.consume('slide', window);
      v.multiplyScalar(Math.exp(-t.droneSwingDrag * dt));
    } else {
      const { wishDir, wishMag } = ctx.intents;
      _dir.copy(wishDir).addScaledVector(_rope, -wishDir.dot(_rope));
      v.addScaledVector(_dir, t.swingSteerAccel * wishMag * dt);
    }
    v.multiplyScalar(Math.exp(-t.swingDrag * dt)).clampLength(0, t.maxSwingSpeed);

    // Position projection: a taut rope pulls the next position back onto its sphere.
    _next.copy(_origin).addScaledVector(v, dt);
    _rope.copy(_next).sub(anchor);
    if (_rope.length() > this.length) _next.copy(anchor).addScaledVector(_rope.normalize(), this.length);
    ctx.setDesiredMove(_next.sub(_origin));
  }

  postMove(ctx: MotorContext, dt: number): void {
    // Something in the way stopped the rope pulling in: it is as long as it has to be.
    this.length = Math.max(this.length, this.origin(ctx, _origin).distanceTo(this.anchor!.position));

    const { x, z } = ctx.velocity;
    if (Math.hypot(x, z) > 0.5) {
      _dir.set(x, 0, z).normalize();
      rotateFacingToward(ctx, _dir, ctx.tuning.ground.rotationSpeed, dt);
    }

    this.groundedTime = ctx.ground.grounded ? this.groundedTime + dt : 0;
    // Flying the drone keeps the line: only letting go ends it.
    if (!this.anchor!.priority && ctx.ground.grounded &&
        this.groundedTime >= this.tuning.groundDetachTime - 1e-9) {
      ctx.airJumpsLeft = ctx.tuning.air.maxAirJumps;
      ctx.airRollsLeft = ctx.tuning.roll.maxAirRolls;
      this.needsRepress = true;
      ctx.emit('movement:landed', { impactSpeed: ctx.ground.impactSpeed });
      ctx.transition('ground');
    }
  }

  exit(ctx: MotorContext, to: string): void {
    this.lastRelease = ctx.simTime;
    if (this.anchor) this.anchor.use = null;
    this.anchor = null;
    if (to !== ZIP_ID) ctx.attachPoint = null; // the rope stays on for the zip
    ctx.emit('ability:released', { ability: SWING_ID, speed: ctx.velocity.length() });
  }

  pose(): PoseId {
    return 'swing';
  }

  /** Turns the horizontal velocity part of the way to where the player looks, keeping its speed. */
  private turnTowardLook(ctx: MotorContext): void {
    const v = ctx.velocity;
    const look = ctx.intents.cameraForward;
    const angle = Math.atan2(v.x * look.z - v.z * look.x, v.x * look.x + v.z * look.z);
    const turn = angle * this.tuning.releaseAimBlend;
    const cos = Math.cos(turn);
    const sin = Math.sin(turn);
    v.set(v.x * cos - v.z * sin, v.y, v.x * sin + v.z * cos);
  }

  private origin(ctx: MotorContext, out: Vector3): Vector3 {
    return out.copy(ctx.position).addScaledVector(UP, this.originHeight);
  }
}
