// Where a segment of each ring is: two crossed rings tipped about her facing, one level.
import { Quaternion, Vector3 } from 'three';

/** Rock, water, fire: tilt about the facing axis and spin (rad/s). */
const TILT = [Math.PI / 4, -Math.PI / 4, 0];
const SPIN = [1.6, -2.1, 2.7];
const axis = new Vector3();
const turn = new Quaternion();
const UP = new Vector3(0, 1, 0);

export function ringPoint(
  out: Vector3, centre: Vector3, yaw: number, radius: number,
  ring: number, segment: number, count: number, time: number,
): Vector3 {
  const angle = (segment / count) * Math.PI * 2 + time * SPIN[ring]!;
  out.set(Math.cos(angle) * radius, 0, Math.sin(angle) * radius);
  turn.setFromAxisAngle(axis.set(0, 0, 1), TILT[ring]!);
  out.applyQuaternion(turn);
  turn.setFromAxisAngle(UP, yaw);
  return out.applyQuaternion(turn).add(centre);
}
