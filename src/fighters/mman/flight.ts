import { defineSection, num, type SectionValues } from '../../config/params';
import type { ButtonState } from '../../input/actions';
import { angleDelta } from '../../core/math';
import { rotateFacingToward, yawFromDirection } from '../../movement/states/common';
import type { MotorContext, MovementState } from '../../movement/types';
import type { AbilityContext, AbilityModule, HintAction } from '../types';

export const FLIGHT = 'mman.flight';

const flightSection = defineSection({
  id: 'flight', label: 'Flight', scope: 'fighter', order: 50, collapsed: false,
  params: {
    holdTime: num('Hold to fly', 0.18, 0.05, 0.5, 0.01, 's'),
    speed: num('Flight speed', 16, 5, 70, 1, 'm/s'),
    sprintSpeed: num('Shift boost speed', 19, 5, 70, 1, 'm/s'),
    response: num('Steering response', 10, 2, 40, 1, '1/s'),
  },
});
type FlightTuning = SectionValues<typeof flightSection>;

class FlightState implements MovementState {
  readonly id = FLIGHT;
  readonly snapToGround = false;
  readonly collisionResponse = 'project';
  readonly hints = { sprintDodge: 'Boost', slide: '' };

  constructor(private readonly tuning: FlightTuning) {}

  profile() { return 'standing' as const; }
  pose(): typeof FLIGHT { return FLIGHT; }
  enter(ctx: MotorContext): void {
    ctx.intents.consume('jump', ctx.tuning.air.jumpBufferTime);
  }
  exit(): void {}

  update(ctx: MotorContext, dt: number): void {
    if (!ctx.intents.jumpHeld) {
      ctx.transition('air', { powered: true });
      return;
    }
    const look = ctx.intents.cameraForward;
    const blend = 1 - Math.exp(-this.tuning.response * dt);
    const speed = ctx.intents.sprintHeld ? this.tuning.sprintSpeed : this.tuning.speed;
    ctx.velocity.multiplyScalar(1 - blend).addScaledVector(look, blend * speed * ctx.moveSpeedScale);
    rotateFacingToward(ctx, look, ctx.tuning.ground.rotationSpeed, dt);
  }

  postMove(ctx: MotorContext): void {
    // Skim the ground until Space is released, even with the default downward camera pitch.
    if (ctx.ground.grounded && ctx.velocity.y < 0) ctx.velocity.y = 0;
  }
}

/** A tap belongs to the normal jump. Only the sustained hold can take over in air. */
export class Flight implements AbilityModule {
  readonly id = FLIGHT;
  private tuning!: FlightTuning;
  private held = 0;

  init(ctx: AbilityContext): void {
    this.tuning = ctx.tuning.register(flightSection, { owner: ctx.def.id });
    ctx.motor.registerState(new FlightState(this.tuning));
  }

  fixedUpdate(ctx: AbilityContext, _button: Readonly<ButtonState>, dt: number): void {
    const snap = ctx.motor.snapshot;
    this.faceTheCamera(ctx, dt);
    this.held = ctx.intents.jumpHeld ? this.held + dt : 0;
    if (this.held >= this.tuning.holdTime && snap.stateId === 'air' && !snap.grounded && !snap.headBlocked) {
      ctx.motor.requestState(FLIGHT);
    }
  }

  /** Moving, he keeps facing where the camera looks, so he can back away and lie into a strafe. */
  private faceTheCamera(ctx: AbilityContext, dt: number): void {
    const { stateId, facingYaw } = ctx.motor.snapshot;
    if (ctx.intents.wishMag === 0 || (stateId !== 'ground' && stateId !== 'air')) return;
    const look = ctx.intents.cameraForward;
    const delta = angleDelta(facingYaw, yawFromDirection(look.x, look.z));
    const limit = ((ctx.movement.ground.rotationSpeed * Math.PI) / 180) * dt;
    ctx.motor.face(facingYaw + Math.max(-limit, Math.min(limit, delta)));
  }

  hint(action: HintAction): string | null { return action === 'jump' ? 'Hold to fly' : null; }
  reset(): void { this.held = 0; }
  dispose(): void {}
}
