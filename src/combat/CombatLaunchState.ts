import type { MotorContext, MovementState } from '../movement/types';
import type { CombatTuning } from './tuning';
import type { Reel } from './types';

interface LaunchTarget {
  reel: Reel | null;
  hitstun: number;
}

export class CombatLaunchState implements MovementState {
  readonly id = 'combat.launch';
  readonly snapToGround = false;
  readonly collisionResponse = 'project';
  readonly hints = { sprintDodge: 'Locked', slide: 'Locked' };

  constructor(private readonly target: LaunchTarget, private readonly tuning: CombatTuning) {}

  profile() { return 'standing' as const; }
  pose() { return 'fall' as const; }
  enter(): void {}
  exit(): void {}
  canBeInterrupted(): boolean { return false; }

  update(ctx: MotorContext, dt: number): void {
    const reel = this.target.reel;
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
  }

  postMove(ctx: MotorContext): void {
    const reel = this.target.reel;
    if (reel) {
      if (ctx.position.distanceToSquared(reel.point) > 0.04 ** 2 && reel.timeLeft > 0) return;
      this.target.reel = null;
      this.target.hitstun = reel.stun;
      ctx.velocity.set(0, reel.popUp, 0);
      return;
    }
    if (this.target.hitstun === 0) ctx.transition(ctx.ground.grounded ? 'ground' : 'air');
  }
}
