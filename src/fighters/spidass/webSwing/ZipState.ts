// The web zip: a hard yank along the rope toward the anchor (docs/spidass-kit.md §2).
import { Vector3 } from 'three';
import type { Profile } from '../../../physics/CharacterBody';
import { rotateFacingToward } from '../../../movement/states/common';
import type { MotorContext, MovementState, PoseId } from '../../../movement/types';
import type { Anchor } from '../../../world/AnchorRegistry';
import { WALL_ID } from '../wallCrawl/WallCrawlState';
import type { WebZipTuning } from './tuning';

export const ZIP_ID = 'spidass.webZip';

export interface ZipRequest {
  anchor: Anchor | null;
}

/** A wall the zip runs into more squarely than this can be crawled. */
const INTO_WALL = -0.5;
const _dirH = new Vector3();
const _target = new Vector3();

export class ZipState implements MovementState {
  readonly id = ZIP_ID;
  readonly snapToGround = false;
  readonly collisionResponse = 'project';
  /** The swing button, set by the ability each tick. */
  held = false;
  private anchor: Anchor | null = null;
  /** From the rope origin to the anchor. */
  private readonly dir = new Vector3();
  private distance = 0;

  constructor(
    private readonly tuning: WebZipTuning,
    /** Height of the rope origin above the feet. */
    private readonly originHeight: number,
    /** The rope is let go: the button has to be pressed again to reuse it. */
    private readonly onExit: () => void,
  ) {}

  profile(): Profile {
    return 'standing';
  }

  canEnter(ctx: MotorContext): boolean {
    return !ctx.headBlocked;
  }

  enter(ctx: MotorContext, _from: string, payload?: unknown): void {
    this.anchor = (payload as ZipRequest).anchor!;
    this.anchor.use = 'zip';
    this.aim(ctx);
    ctx.attachPoint = this.anchor.position;
    const { x, y, z } = this.anchor.position;
    ctx.emit('ability:used', { ability: ZIP_ID, x, y, z });
  }

  update(ctx: MotorContext, dt: number): void {
    const t = this.tuning;
    const v = ctx.velocity;
    if (!this.held || ctx.timeInState >= t.zipMaxTime - 1e-9) {
      ctx.transition('air');
      return;
    }
    if (ctx.intents.consume('jump', ctx.tuning.air.jumpBufferTime)) {
      v.y += t.zipJumpUp; // the slingshot keeps the zip's speed
      ctx.emit('movement:jumped', { kind: 'zip' });
      ctx.transition('air');
      return;
    }
    this.aim(ctx);
    _target.copy(this.dir).multiplyScalar(t.zipSpeed);
    v.lerp(_target, 1 - Math.exp(-t.zipSnap * dt));
    _dirH.set(this.dir.x, 0, this.dir.z);
    if (_dirH.lengthSq() > 1e-4) {
      rotateFacingToward(ctx, _dirH.normalize(), ctx.tuning.ground.rotationSpeed, dt);
    }
  }

  postMove(ctx: MotorContext): void {
    const t = this.tuning;
    const { wall, velocity: v } = ctx;
    this.aim(ctx);
    if (wall.touching && wall.normal.dot(this.dir) < INTO_WALL && ctx.canEnter(WALL_ID)) {
      ctx.transition(WALL_ID, { fromZip: true });
      return;
    }
    if (this.distance <= t.zipArriveDistance) {
      const carried = v.length() * t.zipExitCarry; // read before v is overwritten
      v.copy(this.dir).multiplyScalar(carried);
      v.y += t.zipArrivePop;
      ctx.emit('ability:used', { ability: ZIP_ID, variant: 'arrive' });
      ctx.transition('air');
    }
  }

  exit(ctx: MotorContext): void {
    if (this.anchor) this.anchor.use = null;
    this.anchor = null;
    ctx.attachPoint = null;
    this.onExit();
    ctx.emit('ability:released', { ability: ZIP_ID, speed: ctx.velocity.length() });
  }

  pose(): PoseId {
    return 'zip';
  }

  private aim(ctx: MotorContext): void {
    this.dir.copy(this.anchor!.position).sub(ctx.position);
    this.dir.y -= this.originHeight;
    this.distance = this.dir.length();
    if (this.distance > 1e-6) this.dir.divideScalar(this.distance);
  }
}
