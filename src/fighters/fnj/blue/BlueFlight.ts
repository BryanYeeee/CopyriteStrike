// fnj.blueFlight: J flies where he is steered, or straight home (docs/characters/f-and-j.md §14).
import { Vector3 } from 'three';
import { rotateFacingToward } from '../../../movement/states/common';
import type { MotorContext, MovementState, PoseId } from '../../../movement/types';
import type { Profile } from '../../../physics/CharacterBody';
import type { BlueTuning } from './tuning';

export const BLUE_FLIGHT = 'fnj.blueFlight';
/** Slower than this he looks where the camera does (m/s). */
const HOVER = 2;
const _want = new Vector3();
const _way = new Vector3();

export class BlueFlightState implements MovementState {
  readonly id = BLUE_FLIGHT;
  readonly snapToGround = false;
  readonly collisionResponse = 'project';
  readonly hints = { sprintDodge: 'Faster', slide: 'Down', jump: 'Up' };
  release = false;
  /** Streaking home, to `target`. */
  homing = false;
  readonly target = new Vector3();

  constructor(private readonly tuning: BlueTuning) {}

  profile(): Profile { return 'standing'; }
  canBeInterrupted(): boolean { return this.release; }
  enter(): void { this.release = false; }

  update(ctx: MotorContext, dt: number): void {
    const { tuning: t, target } = this;
    const { velocity: v } = ctx;
    if (this.release) {
      ctx.transition('air', { launched: true });
      return;
    }
    if (this.homing) {
      v.subVectors(target, ctx.position);
      const far = v.length();
      if (far > 1e-6) v.multiplyScalar(Math.min(t.returnSpeed, far / dt) / far);
    } else {
      const { wishDir, wishMag, jumpHeld, slideHeld, sprintHeld } = ctx.intents;
      _want.copy(wishDir).multiplyScalar(wishMag);
      _want.y = Number(jumpHeld) - Number(slideHeld);
      if (_want.lengthSq() > 1) _want.normalize();
      _want.multiplyScalar(sprintHeld ? t.fastSpeed : t.flySpeed);
      v.lerp(_want, 1 - Math.exp(-t.response * dt));
    }
    const moving = Math.hypot(v.x, v.z) > HOVER;
    _way.copy(moving ? v : ctx.intents.cameraForward).setY(0);
    if (_way.lengthSq() > 1e-6) rotateFacingToward(ctx, _way.normalize(), ctx.tuning.ground.rotationSpeed, dt);
  }

  postMove(): void {}
  exit(): void { this.release = false; }
  pose(): PoseId { return 'fall'; }
}
