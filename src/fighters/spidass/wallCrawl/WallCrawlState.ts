// Sticking to and moving over walls, with the wall jump and the mantle (docs/spidass-kit.md §3).
import { MathUtils, Vector3 } from 'three';
import type { Profile } from '../../../physics/CharacterBody';
import { Layer } from '../../../physics/collisionGroups';
import { createHit, type PhysicsQueries } from '../../../physics/PhysicsWorld';
import { yawFromDirection } from '../../../movement/states/common';
import type { MotorContext, MovementState, PoseId } from '../../../movement/types';
import type { WallCrawlTuning } from './tuning';

export const WALL_ID = 'spidass.wallCrawl';

export interface WallRequest {
  fromZip?: boolean;
  /** Horizontal speed just before reaching the wall, for the wall run. */
  runSpeed?: number;
  /** Seconds since a zip reached its anchor. */
  sinceZip?: number;
}

/** A wall must still be there this far below the top of the head to be crawled. */
const HEAD_MARGIN = 0.1;
/** Pushing up at least this much counts as climbing, for the mantle. */
const CLIMB_INPUT = 0.1;
const UP = new Vector3(0, 1, 0);
const DOWN = new Vector3(0, -1, 0);
const _origin = new Vector3();
const _dir = new Vector3();
const _up = new Vector3();
const _side = new Vector3();
const _look = new Vector3();
const _right = new Vector3();
const _target = new Vector3();
const _move = new Vector3();

export class WallCrawlState implements MovementState {
  readonly id = WALL_ID;
  readonly snapToGround = false;
  readonly collisionResponse = 'project';
  readonly hints = { slide: 'Drop' };
  /** Out of the wall, horizontal, eased around bends. */
  readonly normal = new Vector3(0, 0, 1);
  private lastExit = -Infinity;
  private zipArrival = -Infinity;
  private lostTime = 0;
  private climbing = false;
  private readonly hit = createHit();

  constructor(
    private readonly tuning: WallCrawlTuning,
    private readonly physics: PhysicsQueries,
    private readonly body: { radius: number; standingHeight: number; tetherOrigin: number },
  ) {}

  profile(): Profile {
    return 'standing';
  }

  /** Not just after leaving, and only on walls taller than the body: curbs and boxes fail. */
  canEnter(ctx: MotorContext): boolean {
    if (ctx.simTime - this.lastExit < this.tuning.wallReattachCooldown - 1e-9) return false;
    return this.wallAt(ctx, ctx.wall.normal, this.body.standingHeight - HEAD_MARGIN);
  }

  enter(ctx: MotorContext, from: string, payload?: unknown): void {
    const t = this.tuning;
    const request = (payload ?? {}) as WallRequest;
    const n = this.normal.copy(ctx.wall.normal);
    const v = ctx.velocity;
    ctx.facingYaw = yawFromDirection(-n.x, -n.z);
    if (t.wallRefillsAirMoves) {
      ctx.airJumpsLeft = ctx.tuning.air.maxAirJumps;
      ctx.airRollsLeft = ctx.tuning.roll.maxAirRolls;
    }
    v.addScaledVector(n, -v.dot(n));
    if (from === 'ground') v.y = Math.max(v.y, (request.runSpeed ?? 0) * t.wallRunCarry);
    // A zip usually pops into the wall a moment after arriving: that counts from the arrival.
    this.zipArrival = ctx.simTime - (request.fromZip ? 0 : request.sinceZip ?? Infinity);
    this.lostTime = 0;
    this.climbing = false;
    ctx.emit('ability:used', { ability: WALL_ID });
  }

  update(ctx: MotorContext, dt: number): void {
    const t = this.tuning;
    const v = ctx.velocity;
    if (ctx.intents.consume('jump', ctx.tuning.air.jumpBufferTime)) {
      this.jump(ctx);
      return;
    }
    if (ctx.intents.consume('slide', ctx.tuning.input.actionBufferTime)) {
      v.copy(this.normal).multiplyScalar(t.wallDropSpeed);
      ctx.transition('air');
      return;
    }
    this.steer(ctx, _target);
    _target.sub(v).clampLength(0, t.crawlAccel * dt);
    v.add(_target); // no gravity: it sticks
    _move.copy(v).multiplyScalar(dt).addScaledVector(this.normal, -t.wallStickDistance);
    ctx.setDesiredMove(_move);
  }

  postMove(ctx: MotorContext, dt: number): void {
    const t = this.tuning;
    const v = ctx.velocity;
    if (ctx.wall.touching) {
      this.normal.lerp(ctx.wall.normal, 1 - Math.exp(-t.wallTurnSharpness * dt)).setY(0).normalize();
      ctx.facingYaw = yawFromDirection(-this.normal.x, -this.normal.z);
      this.lostTime = 0;
    } else {
      this.lostTime += dt;
      if (this.lostTime >= t.wallLoseTime - 1e-9) {
        // Climbed off the top: hop over the edge. Off a side or a corner: just drop.
        const overTop = this.climbing && !this.wallAt(ctx, this.normal, this.body.tetherOrigin);
        if (overTop && this.ledgeAhead(ctx)) {
          v.copy(this.normal).multiplyScalar(-t.mantleForwardSpeed);
          v.y = t.mantleUpSpeed;
        }
        ctx.transition('air');
        return;
      }
    }
    if (ctx.ground.grounded && v.y <= 0) ctx.transition('ground');
  }

  exit(ctx: MotorContext): void {
    this.lastExit = ctx.simTime;
  }

  pose(): PoseId {
    return 'wallCrawl';
  }

  /** The speed the input asks for: W/S along the wall's up, A/D as they look on screen. */
  private steer(ctx: MotorContext, out: Vector3): void {
    const { wishDir, wishMag, cameraForward, sprintHeld } = ctx.intents;
    const n = this.normal;
    _look.set(cameraForward.x, 0, cameraForward.z).normalize();
    _right.set(-_look.z, 0, _look.x);
    _up.copy(UP).addScaledVector(n, -n.y).normalize();
    _side.copy(_right).addScaledVector(n, -_right.dot(n));
    // Looking along the wall leaves no sideways screen direction: use the wall's own.
    if (_side.lengthSq() < 0.04) _side.crossVectors(UP, n);
    _side.normalize();
    const forward = MathUtils.clamp(wishDir.dot(_look) * wishMag, -1, 1);
    const right = MathUtils.clamp(wishDir.dot(_right) * wishMag, -1, 1);
    this.climbing = forward > CLIMB_INPUT;
    const speed = sprintHeld ? this.tuning.crawlSprintSpeed : this.tuning.crawlSpeed;
    out.copy(_up).multiplyScalar(forward).addScaledVector(_side, right).multiplyScalar(speed);
  }

  private jump(ctx: MotorContext): void {
    const t = this.tuning;
    const n = this.normal;
    const v = ctx.velocity;
    const look = ctx.intents.cameraForward;
    _look.set(look.x, 0, look.z).normalize();
    const into = _look.dot(n);
    if (into < 0) _look.addScaledVector(n, -into);
    _look.normalize();
    v.copy(n).multiplyScalar(t.wallJumpOut).addScaledVector(_look, t.wallJumpAim);
    v.y = t.wallJumpUp;
    if (ctx.simTime - this.zipArrival <= t.zipJumpWindow) {
      v.addScaledVector(_dir.copy(v).normalize(), t.zipJumpBonus);
    }
    ctx.facingYaw = yawFromDirection(v.x, v.z);
    ctx.emit('movement:jumped', { kind: 'wall' });
    ctx.transition('air', { jumped: true });
  }

  /** Whether there is something to land on just past the wall. */
  private ledgeAhead(ctx: MotorContext): boolean {
    const { radius, tetherOrigin } = this.body;
    _origin.copy(ctx.position).addScaledVector(this.normal, -(radius + this.tuning.wallProbeReach));
    _origin.y += tetherOrigin;
    const reach = tetherOrigin + this.tuning.mantleReach;
    return this.physics.raycast(_origin, DOWN, reach, Layer.WORLD, this.hit);
  }

  /** Whether there is wall behind `-normal` at this height above the feet. */
  private wallAt(ctx: MotorContext, normal: Vector3, height: number): boolean {
    _origin.copy(ctx.position).y += height;
    _dir.copy(normal).negate();
    const reach = this.body.radius + this.tuning.wallProbeReach;
    return this.physics.raycast(_origin, _dir, reach, Layer.WORLD, this.hit);
  }
}
