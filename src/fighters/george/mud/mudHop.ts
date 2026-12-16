// The mud-hop's pure math (docs/characters/george-pig.md §6). No sim state, easy to test.
import type { Vector3 } from 'three';
import { clamp } from '../../../core/math';

/**
 * The launch velocity that carries a ball from the origin to `delta` in exactly `flight`
 * seconds under `gravity` (a positive m/s²): v = Δ / tf + (0, ½ g tf, 0).
 */
export function leadVelocity(delta: Vector3, flight: number, gravity: number, out: Vector3): Vector3 {
  return out.set(
    delta.x / flight,
    delta.y / flight + 0.5 * gravity * flight,
    delta.z / flight,
  );
}

/**
 * The seconds the rest of a hop should take to land on a puddle `distance` away at `speed`,
 * kept within `flex` of the nominal remaining time.
 */
export function flexedRemaining(
  distance: number, speed: number, nominalRemaining: number, flex: number,
): number {
  return clamp(distance / Math.max(speed, 1e-3),
    nominalRemaining * (1 - flex), nominalRemaining * (1 + flex));
}

/**
 * Turns a horizontal unit direction (ax, az) toward (bx, bz) by at most `maxRad`, writing
 * the result to `out` (x and z).
 */
export function turnToward(
  ax: number, az: number, bx: number, bz: number, maxRad: number, out: Vector3,
): Vector3 {
  const angle = Math.atan2(ax * bz - az * bx, ax * bx + az * bz); // signed, a → b
  const turn = clamp(angle, -maxRad, maxRad);
  const c = Math.cos(turn);
  const s = Math.sin(turn);
  return out.set(ax * c - az * s, out.y, ax * s + az * c);
}
