import type { MotorContext, MovementState } from '../movement/types';
import { bounceSpeed } from './bounce';
import type { CombatTuning } from './tuning';
import type { Reel } from './types';

interface LaunchTarget {
  reel: Reel | null;
  hitstun: number;
  /** Coming down from a slam. */
  stick: boolean;
  /** Its next landing throws it back up. */
  bounce: boolean;
  readonly id: string;
}

export class CombatLaunchState implements MovementState {
  readonly id = 'combat.launch';
  readonly snapToGround = false;
  readonly collisionResponse = 'project';
  readonly hints = { sprintDodge: 'Locked', slide: 'Locked' };

  constructor(private readonly target: LaunchTarget, private readonly tuning: CombatTuning) {}

  /** How fast it was falling going into this tick's move. */
  private fall = 0;

  profile() { return 'standing' as const; }
  pose() { return 'fall' as const; }
  enter(): void {}
  exit(): void { this.target.bounce = false; }
  canBeInterrupted(): boolean { return false; }

  private release(ctx: MotorContext, reel: Reel): void {
    reel.pinned = false;
    this.target.reel = null;
    this.target.hitstun = reel.stun;
    ctx.velocity.set(0, reel.popUp, 0);
  }

  update(ctx: MotorContext, dt: number): void {
    const reel = this.target.reel;
    if (reel?.follow) {
      this.target.hitstun = Math.max(0, this.target.hitstun - dt);
      ctx.velocity.copy(reel.point).sub(ctx.position).multiplyScalar(1 / dt);
      return;
    }
    if (reel?.pinned) {
      this.target.hitstun = Math.max(0, this.target.hitstun - dt);
      ctx.velocity.set(0, 0, 0);
      reel.hold! -= dt;
      if (reel.hold! <= 0) this.release(ctx, reel);
      return;
    }
    if (reel) {
      reel.timeLeft -= dt;
      ctx.velocity.copy(reel.point).sub(ctx.position);
      const distance = ctx.velocity.length();
      if (distance > 0) ctx.velocity.multiplyScalar(Math.min(1 / dt, reel.speed / distance));
      return;
    }
    this.target.hitstun = Math.max(0, this.target.hitstun - dt);
    const drag = Math.exp(-this.tuning.launchDrag * dt);
    ctx.velocity.x *= drag;
    ctx.velocity.z *= drag;
    const air = ctx.tuning.air;
    ctx.velocity.y = Math.max(-air.maxFallSpeed, ctx.velocity.y - air.gravity * dt);
    this.fall = -ctx.velocity.y;
  }

  postMove(ctx: MotorContext): void {
    const reel = this.target.reel;
    if (reel) {
      if (reel.pinned) return;
      if (ctx.position.distanceToSquared(reel.point) > 0.04 ** 2 && reel.timeLeft > 0) return;
      if ((reel.hold ?? 0) > 0) reel.pinned = true;
      else this.release(ctx, reel);
      return;
    }
    if (this.target.bounce && ctx.ground.grounded && this.fall > 0) {
      this.target.bounce = false;
      const up = bounceSpeed(this.fall, this.tuning);
      if (up > 0) {
        ctx.velocity.y = up;
        return;
      }
    }
    if (this.target.stick && ctx.ground.grounded) {
      this.target.stick = false;
      ctx.velocity.set(0, 0, 0);
      const { x, y, z } = ctx.position;
      ctx.emit('combat:slammed', { target: this.target.id, x, y, z });
    }
    if (this.target.hitstun === 0) ctx.transition(ctx.ground.grounded ? 'ground' : 'air');
  }
}
