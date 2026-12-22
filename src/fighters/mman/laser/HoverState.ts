// Planted while the beam fires (docs/characters/m-man.md §9.1): rooted on the ground, hanging
// still in the air, turning with the camera.
import { yawFromDirection } from '../../../movement/states/common';
import type { MotorContext, MovementState } from '../../../movement/types';
import { FLIGHT } from '../flight';
import type { LaserTuning } from './tuning';

export const HOVER = 'mman.hover';
/** Seconds round the air dance. */
const DANCE = 1;

export class HoverState implements MovementState {
  readonly id = HOVER;
  readonly snapToGround = false;
  readonly collisionResponse = 'project';
  readonly hints = { sprintDodge: '', slide: '', jump: '' };
  /** The beam has stopped. */
  done = false;
  private grounded = true;
  private time = 0;

  constructor(private readonly tuning: LaserTuning) {}

  profile() { return 'standing' as const; }
  pose() { return this.grounded ? 'mman.laser' as const : 'mman.laser.air' as const; }
  /** Round the air dance. */
  progress(): number { return (this.time / DANCE) % 1; }
  /** A zoom or a burst may carry him off. */
  canBeInterrupted(byId: string): boolean { return byId === 'mman.zoom'; }
  enter(): void {
    this.done = false;
    this.time = 0;
  }
  exit(): void {}

  update(ctx: MotorContext, dt: number): void {
    ctx.intents.consume('jump', ctx.tuning.air.jumpBufferTime);
    this.grounded = ctx.ground.grounded;
    this.time += dt;
    if (this.done) {
      if (ctx.intents.jumpHeld && !ctx.ground.grounded) ctx.transition(FLIGHT);
      else if (ctx.ground.grounded) ctx.transition('ground');
      else ctx.transition('air', { powered: true });
      return;
    }
    if (ctx.ground.grounded) ctx.velocity.set(0, 0, 0);
    else ctx.velocity.multiplyScalar(Math.exp((-3 / this.tuning.stopTime) * dt));
    const look = ctx.intents.cameraForward;
    if (look.x * look.x + look.z * look.z > 1e-4) ctx.facingYaw = yawFromDirection(look.x, look.z);
  }

  postMove(): void {}
}
