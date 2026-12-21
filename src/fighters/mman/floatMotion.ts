// The float (docs/characters/m-man.md §6.1) and how far a strafe lays him on his side (§6.2).
// Presentation only: the capsule's feet stay on the floor.
import { MathUtils, Quaternion, Vector3 } from 'three';
import { defineSection, num, type SectionValues } from '../../config/params';
import type { MotorSnapshot } from '../../movement/types';

export const floatSection = defineSection({
  id: 'float', label: 'Float', scope: 'fighter', order: 63, collapsed: true,
  params: {
    hoverHeight: num('Hover height', 0.35, 0, 1, 0.01, 'm'),
    hoverBob: num('Hover bob', 0.05, 0, 0.15, 0.005, 'm'),
    hoverBobRate: num('Bob rate', 0.8, 0, 2.4, 0.05, 'Hz'),
    landSquash: num('Landing squash', 0.12, 0, 0.36, 0.01, 'm'),
  },
});
export type FloatTuning = SectionValues<typeof floatSection>;

/** How far a side-lying chest turns toward the camera (rad). */
const CHEST_TURN = 0.7;
/** Below this speed a strafe only partly lies him down (m/s). */
const FULL_STRAFE_SPEED = 4;
const UP = new Vector3(0, 1, 0);
const FORWARD_AXIS = new Vector3(0, 0, 1);
const _turn = new Quaternion();

export class FloatMotion {
  /** Height of the figure above the capsule's feet (m). */
  lift = 0;
  /** −1 lying on his left side, 1 on his right, 0 upright. */
  side = 0;
  /** Share of the horizontal speed along his facing, −1..1, faded in with speed. */
  ahead = 0;
  private time = 0;
  private squash = 0;
  private squashSpeed = 0;
  private fallSpeed = 0;
  private airborne = false;

  update(snap: MotorSnapshot, dt: number, tuning: FloatTuning, sharpness: number): void {
    this.time += dt;
    const { x, z } = snap.velocity;
    const speed = Math.hypot(x, z);
    const sin = Math.sin(snap.facingYaw);
    const cos = Math.cos(snap.facingYaw);
    const gait = snap.pose === 'run' || snap.pose === 'sprint' ? Math.min(1, speed / FULL_STRAFE_SPEED) : 0;
    const right = speed > 1e-3 ? (x * cos - z * sin) / speed : 0;
    const ahead = speed > 1e-3 ? (-x * sin - z * cos) / speed : 0;
    const blend = 1 - Math.exp(-sharpness * 0.5 * dt);
    // Squared, so a diagonal is half rolled.
    this.side += (right * Math.abs(right) * gait - this.side) * blend;
    this.ahead += (ahead * gait - this.ahead) * blend;

    if (this.airborne && snap.grounded) {
      this.squashSpeed += tuning.landSquash * Math.min(1, this.fallSpeed / 12) * 28;
    }
    this.airborne = !snap.grounded;
    this.fallSpeed = Math.max(0, -snap.velocity.y);
    // A damped spring, in small steps so a long frame can't blow it up.
    for (let left = Math.min(dt, 0.1); left > 0; left -= 1 / 120) {
      const h = Math.min(left, 1 / 120);
      this.squashSpeed += (-260 * this.squash - 17 * this.squashSpeed) * h;
      this.squash += this.squashSpeed * h;
    }

    const height = snap.pose === 'crouch' ? tuning.hoverHeight / 2 : tuning.hoverHeight;
    const bob = tuning.hoverBob * Math.sin(2 * Math.PI * tuning.hoverBobRate * this.time);
    this.lift = height + bob - this.squash;
  }

  /** The whole-body roll of the side-lying strafe, chest turned toward the camera. */
  tilt(out: Quaternion): Quaternion {
    return out.setFromAxisAngle(FORWARD_AXIS, -MathUtils.degToRad(90) * this.side)
      .multiply(_turn.setFromAxisAngle(UP, CHEST_TURN * this.side));
  }
}
