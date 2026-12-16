import { Vector3 } from 'three';
import { SIM_HZ } from '../../../core/constants';
import { rotateFacingToward } from '../../../movement/states/common';
import type { MotorContext, MovementState } from '../../../movement/types';
import { SOLIDS } from '../../../physics/collisionGroups';
import { createHit, type PhysicsQueries } from '../../../physics/PhysicsWorld';
import type { FireTuning } from './tuning';

export const DIVE_ID = '4v4t4r.fireDive';
/** A dive that finds no floor gives up (s). */
const FAILSAFE = 2.5;
/** Keeps her pressed to the floor through the kneel (m/s). */
const SETTLE = 2;

/** What the dive needs from the move that started it. */
export interface DiveControl {
  /** Unit direction of the dive, kept current from the crosshair while she hangs. */
  aim(out: Vector3): void;
  /** The slam, once: where, and how far she fell to get there. */
  impact(at: Vector3, drop: number): void;
}

const ground = createHit();

/** Hang with a fist to the sky, streak at the crosshair, land in a kneel. */
export class DiveState implements MovementState {
  readonly id = DIVE_ID;
  readonly snapToGround = false;
  readonly collisionResponse = 'project';
  readonly hints = {};
  private landedAt: number | null = null;
  private phase = 0;
  private slammed = false;
  private startY = 0;
  private readonly dir = new Vector3(0, -1, 0);
  private readonly at = new Vector3();

  constructor(
    private readonly tuning: FireTuning, private readonly physics: PhysicsQueries,
    private readonly control: DiveControl,
  ) {}

  profile() { return 'standing' as const; }
  pose(): typeof DIVE_ID { return DIVE_ID; }
  /** 0 hanging, 0.5 diving, 1 kneeling. */
  progress(): number { return this.phase; }

  canEnter(ctx: MotorContext): boolean {
    return !ctx.ground.grounded;
  }

  enter(ctx: MotorContext): void {
    this.landedAt = null;
    this.phase = 0;
    this.slammed = false;
    this.startY = ctx.position.y;
  }

  exit(): void {}

  update(ctx: MotorContext): void {
    const t = this.tuning;
    const v = ctx.velocity;
    if (this.landedAt !== null) {
      v.set(0, -SETTLE, 0);
      if (ctx.timeInState - this.landedAt >= t.kneelTime - 1e-9) ctx.transition('ground');
      return;
    }
    if (ctx.timeInState < t.diveHang) {
      v.set(0, 0, 0);
      this.control.aim(this.dir);
      rotateFacingToward(ctx, this.dir, ctx.tuning.ground.rotationSpeed * 4, 1 / SIM_HZ);
      return;
    }
    if (ctx.timeInState >= FAILSAFE) {
      ctx.transition('air', { powered: true });
      return;
    }
    this.phase = 0.5;
    // The longer the fall, the faster, up to a limit.
    const speed = Math.min(t.diveSpeedMax, t.diveSpeed + t.diveAccel * (ctx.timeInState - t.diveHang));
    v.copy(this.dir).multiplyScalar(speed);
    this.lookAhead(ctx, speed);
  }

  postMove(ctx: MotorContext): void {
    if (this.landedAt !== null || this.phase === 0 || !ctx.ground.grounded) return;
    this.landedAt = ctx.timeInState;
    this.phase = 1;
    ctx.velocity.set(0, 0, 0);
    this.slam(ctx.position);
  }

  /** The ring comes a touch before her knee does. */
  private lookAhead(ctx: MotorContext, speed: number): void {
    const reach = speed * this.tuning.diveRingLead;
    if (this.slammed || reach <= 0) return;
    if (!this.physics.raycast(ctx.position, this.dir, reach, SOLIDS, ground) || ground.normal.y < 0.6) return;
    this.slam(this.at.copy(ctx.position).addScaledVector(this.dir, ground.distance));
  }

  private slam(at: Vector3): void {
    if (this.slammed) return;
    this.slammed = true;
    this.control.impact(at, Math.max(0, this.startY - at.y));
  }
}
