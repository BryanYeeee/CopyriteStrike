import type { MotorContext, MovementState } from '../../../movement/types';

export const BACKFLIP_ID = '4v4t4r.backflip';

/** Flipping back off the scooter: the recoil carries her, and steering waits for the flip. */
export class BackflipState implements MovementState {
  readonly id = BACKFLIP_ID;
  readonly snapToGround = false;
  readonly collisionResponse = 'project';
  readonly hints = { sprintDodge: 'Air roll' };
  private duration = 0;

  profile() { return 'standing' as const; }
  pose(): typeof BACKFLIP_ID { return BACKFLIP_ID; }
  progress(ctx: MotorContext): number {
    return this.duration > 0 ? Math.min(1, ctx.timeInState / this.duration) : 1;
  }

  canEnter(ctx: MotorContext): boolean {
    return !ctx.ground.grounded && !ctx.headBlocked;
  }

  enter(ctx: MotorContext): void {
    this.duration = ctx.tuning.air.flipDuration;
  }

  exit(): void {}

  update(ctx: MotorContext, dt: number): void {
    if (ctx.canEnter('airRoll') && ctx.intents.consume('dodge', ctx.tuning.input.actionBufferTime)) {
      ctx.transition('airRoll');
      return;
    }
    if (ctx.timeInState >= this.duration - 1e-9) {
      ctx.transition('air', { powered: true });
      return;
    }
    const { gravity, maxFallSpeed } = ctx.tuning.air;
    ctx.velocity.y = Math.max(ctx.velocity.y - gravity * dt, -maxFallSpeed);
  }

  postMove(ctx: MotorContext): void {
    if (ctx.ground.grounded && ctx.velocity.y <= 0) ctx.transition('air');
  }
}
