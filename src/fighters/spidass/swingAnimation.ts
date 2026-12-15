// The procedural swing: the body follows the rope, the legs pump (docs/spidass-kit.md §11).
import { MathUtils, Quaternion, Vector3 } from 'three';
import { clamp, lerp } from '../../core/math';
import { setJoint, type Pose } from '../../presentation/pose';
import { legs } from '../../presentation/poses';
import type { AnimationTuning } from '../../presentation/tuning';

const UP = new Vector3(0, 1, 0);
const _local = new Vector3();
const _full = new Quaternion();

/**
 * Shapes the pose and the body's tilt from the rope. `toAnchor` is the world direction from
 * the body to the anchor; `vy` the vertical speed.
 */
export function swingAnimation(
  pose: Pose, tilt: Quaternion, toAnchor: Vector3, facingYaw: number, vy: number,
  tuning: AnimationTuning,
): void {
  _local.copy(toAnchor).applyAxisAngle(UP, -facingYaw).normalize();
  const angle = Math.acos(clamp(_local.y, -1, 1));
  const limit = MathUtils.degToRad(tuning.swingTiltMax);
  _full.setFromUnitVectors(UP, _local);
  tilt.identity().slerp(_full, angle > limit ? limit / angle : 1);

  // −1 falling into the arc … 1 rising out of it.
  const rise = clamp(vy / tuning.swingUpswingSpeed, -1, 1);
  const upswing = Math.max(0, rise);
  const bottom = clamp(1 - angle / MathUtils.degToRad(tuning.swingTuckArc), 0, 1);
  const thigh = lerp(-0.45, 0.9, (rise + 1) / 2) + 0.5 * bottom;
  const shin = -0.25 - 1.4 * bottom - 0.35 * Math.max(0, -rise);
  legs(pose, thigh, shin, thigh - 0.25, shin - 0.3);
  // The free arm reaches ahead on the way up.
  setJoint(pose, 'upperArmL', lerp(-0.4, 2.1, upswing), 0, -0.25 - 0.3 * (1 - upswing));
  setJoint(pose, 'foreArmL', 0.35);
  setJoint(pose, 'spine', lerp(0.12, -0.15, (rise + 1) / 2));
  setJoint(pose, 'head', 0.2);
}
