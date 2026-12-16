import { yawFromDirection } from '../../movement/states/common';
import type { MotorContext, MovementState } from '../../movement/types';

export const BLOOD_CONTROL = '4v4t4r.bloodControl';

/** Hold the caster in place while leaving the crosshair and combat controls live. */
export class BloodControlState implements MovementState {
  readonly id = BLOOD_CONTROL;
  readonly snapToGround = false;
  readonly collisionResponse = 'project';

  profile() { return 'standing' as const; }
  pose() { return 'idle' as const; }
  enter(): void {}
  exit(): void {}
  postMove(): void {}

  update(ctx: MotorContext): void {
    ctx.velocity.set(0, 0, 0);
    const { cameraForward: look } = ctx.intents;
    ctx.facingYaw = yawFromDirection(look.x, look.z);
    // Discard actions pressed during the cast instead of executing them on release.
    ctx.intents.consumeSprintPress();
    ctx.intents.consume('jump', ctx.tuning.air.jumpBufferTime);
    ctx.intents.consume('slide', ctx.tuning.input.actionBufferTime);
    ctx.intents.consume('dodge', ctx.tuning.input.actionBufferTime);
  }
}
