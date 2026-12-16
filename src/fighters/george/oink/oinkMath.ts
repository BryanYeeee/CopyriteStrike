// Big Oink's pure math (docs/characters/george-pig.md §7): the aimed direction and the recoil.
import type { Vector3 } from 'three';
import { clamp } from '../../../core/math';

/** The crosshair's direction with its pitch multiplied by `gain`, clamped to ±90°. */
export function oinkDirection(aim: Vector3, gain: number, out: Vector3): Vector3 {
  const flat = Math.hypot(aim.x, aim.z);
  const pitch = clamp(Math.atan2(aim.y, flat) * gain, -Math.PI / 2, Math.PI / 2);
  if (flat < 1e-6) return out.set(0, Math.sign(aim.y) || 1, 0);
  const c = Math.cos(pitch);
  return out.set((aim.x / flat) * c, Math.sin(pitch), (aim.z / flat) * c);
}

/**
 * The recoil velocity: −d × recoil, its vertical part × `verticalScale`, all × decay^airOinks.
 * Grounded, the vertical part is at least `groundLift`, so friction never eats the push.
 */
export function oinkRecoil(
  d: Vector3, recoil: number, verticalScale: number, decay: number, airOinks: number,
  grounded: boolean, groundLift: number, out: Vector3,
): Vector3 {
  const k = Math.pow(decay, airOinks);
  out.set(-d.x * recoil, -d.y * recoil * verticalScale, -d.z * recoil).multiplyScalar(k);
  if (grounded) out.y = Math.max(out.y, groundLift);
  return out;
}

/** What the push does to a velocity: a lift replaces a fall; a downward push just adds. */
export function applyRecoil(v: Vector3, r: Vector3): Vector3 {
  v.x += r.x;
  v.z += r.z;
  v.y = r.y > 0 ? Math.max(v.y, 0) + r.y : v.y + r.y;
  return v;
}
