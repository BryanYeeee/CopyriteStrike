// Horizontal velocity in speed + direction form (docs/movement-system.md §6). Pure.
import type { Vector3 } from 'three';

export interface LocoParams {
  maxSpeed: number;
  accel: number;
  noInputDecel: number;
  reverseDecel: number;
  /** Lateral acceleration budget: turn rate = turnGrip / speed. */
  turnGrip: number;
  /** 1/s, exponential bleed of speed above the target. */
  overspeedFriction: number;
  reverseAngleDeg: number;
}

export function createLocoParams(): LocoParams {
  return {
    maxSpeed: 0, accel: 0, noInputDecel: 0, reverseDecel: 0,
    turnGrip: 0, overspeedFriction: 0, reverseAngleDeg: 180,
  };
}

/** Updates the x/z of `v` in place. `wishDir` is a horizontal unit vector. */
export function locomote(
  v: Vector3, wishDir: Vector3, wishMag: number, p: LocoParams, dt: number,
): Vector3 {
  let speed = Math.hypot(v.x, v.z);
  const target = p.maxSpeed * wishMag;

  if (wishMag < 0.01) {
    if (speed === 0) return v;
    let next = speed * Math.exp(-p.overspeedFriction * dt);
    next = Math.max(0, next - p.noInputDecel * dt);
    v.x *= next / speed;
    v.z *= next / speed;
    return v;
  }

  if (speed < 0.05) {
    // From rest: the direction is instant.
    const start = Math.min(target, p.accel * dt);
    v.x = wishDir.x * start;
    v.z = wishDir.z * start;
    return v;
  }

  let dx = v.x / speed;
  let dz = v.z / speed;
  const angle = Math.atan2(dx * wishDir.z - dz * wishDir.x, dx * wishDir.x + dz * wishDir.z);

  if (Math.abs(angle) > (p.reverseAngleDeg * Math.PI) / 180) {
    speed -= p.reverseDecel * dt; // brake through zero
    if (speed > 0) {
      v.x = dx * speed;
      v.z = dz * speed;
    } else {
      const back = Math.min(target, -speed);
      v.x = wishDir.x * back;
      v.z = wishDir.z * back;
    }
    return v;
  }

  const limit = (p.turnGrip / Math.max(speed, 1)) * dt;
  const turn = Math.max(-limit, Math.min(limit, angle));
  const cos = Math.cos(turn);
  const sin = Math.sin(turn);
  [dx, dz] = [dx * cos - dz * sin, dx * sin + dz * cos];

  if (speed < target) speed = Math.min(target, speed + p.accel * dt);
  else speed = target + (speed - target) * Math.exp(-p.overspeedFriction * dt);
  v.x = dx * speed;
  v.z = dz * speed;
  return v;
}
