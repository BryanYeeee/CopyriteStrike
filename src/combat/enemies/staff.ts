import { MathUtils, Vector3 } from 'three';
import { rayCapsule } from '../hitTests';
import type { Combatant } from '../types';
import type { Mannequin } from './Mannequin';

export const CHARGE = 0.4, FLIGHT = 0.6;
export const RAISE = 0.28, SLAM = 0.22, STAFF = RAISE + SLAM + 0.36;
export const GRIP_X = 0.345, STAFF_YAW = -0.34, TIP = 1.12;

/** The grip and pole angle drive both the instanced animation and contact test. */
export class StaffPose {
  y = 0;
  z = 0;
  pitch = 0;
  crouch = 0;
  warning = 0;

  sample(m: Mannequin, time = STAFF - m.remaining): void {
    const flight = m.phase === 'vault' ? Math.max(0, FLIGHT - m.remaining) : 0;
    const airborne = Math.sin(Math.PI * Math.min(1, flight / FLIGHT));
    const charging = m.phase === 'charge' ? MathUtils.smoothstep(CHARGE - m.remaining, 0, CHARGE)
      : m.phase === 'vault' ? 1 - MathUtils.smoothstep(flight, 0, 0.16) : 0;
    const t = m.phase === 'staff' ? time : 0;
    const raise = MathUtils.smoothstep(t, 0, RAISE);
    const slam = MathUtils.smoothstep(t, RAISE, RAISE + SLAM);
    const recover = MathUtils.smoothstep(t, RAISE + SLAM, STAFF);
    const lift = raise - slam, follow = slam - recover;
    this.crouch = charging * 0.23 + follow * 0.12;
    this.y = 1.24 + lift * 0.35 - follow * 0.23 - this.crouch + airborne * 0.14;
    this.z = 0.31 - lift * 0.21 + follow * 0.26;
    this.pitch = -0.63 * lift + 2.05 * follow + charging * 0.77 - airborne * 0.42;
    this.warning = Math.max(airborne * 0.7, charging, lift);
  }
}

const pose = new StaffPose();
const origin = new Vector3(), axis = new Vector3(), low = new Vector3(), high = new Vector3();

export function staffContact(m: Mannequin, player: Combatant, dt: number, point: Vector3): boolean {
  const t = STAFF - m.remaining;
  if (t < RAISE || t - dt > RAISE + SLAM) return false;
  low.copy(player.position).y += player.radius;
  high.copy(player.position).y += player.height - player.radius;
  const { x, z } = m.direction;
  // Subdivide the downswing to catch a fast-moving tip between 60 Hz ticks.
  const start = Math.max(RAISE, t - dt), end = Math.min(RAISE + SLAM, t);
  for (let i = 0; i <= 2; i++) {
    pose.sample(m, start + (end - start) * i / 2);
    origin.set(z * GRIP_X + x * pose.z, pose.y, -x * GRIP_X + z * pose.z)
      .multiplyScalar(m.scale).add(m.position);
    const side = Math.sin(STAFF_YAW) * Math.sin(pose.pitch);
    const front = Math.cos(STAFF_YAW) * Math.sin(pose.pitch);
    axis.set(z * side + x * front, Math.cos(pose.pitch), -x * side + z * front);
    const d = rayCapsule(origin, axis, TIP * m.scale, low, high, player.radius + 0.05 * m.scale);
    if (d >= 0) {
      point.copy(origin).addScaledVector(axis, d);
      return true;
    }
  }
  return false;
}
