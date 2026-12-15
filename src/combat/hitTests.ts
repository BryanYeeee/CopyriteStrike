// Geometry for hits: rays and points against capsules, and aim cones. Pure.
import { Vector3 } from 'three';

const EPSILON = 1e-9;
const _ab = new Vector3();
const _ap = new Vector3();
const _oc = new Vector3();
const _closest = new Vector3();

export function distanceToSegment(point: Vector3, a: Vector3, b: Vector3): number {
  _ab.copy(b).sub(a);
  const lengthSq = _ab.lengthSq();
  const t = lengthSq > EPSILON ? _ap.copy(point).sub(a).dot(_ab) / lengthSq : 0;
  _closest.copy(a).addScaledVector(_ab, Math.min(1, Math.max(0, t)));
  return _closest.distanceTo(point);
}

/** Distance from a point to a capsule's surface; zero or less is inside. */
export function pointCapsuleDistance(point: Vector3, a: Vector3, b: Vector3, radius: number): number {
  return distanceToSegment(point, a, b) - radius;
}

function raySphere(origin: Vector3, dir: Vector3, center: Vector3, radius: number): number {
  _oc.copy(origin).sub(center);
  const b = dir.dot(_oc);
  const h = b * b - (_oc.lengthSq() - radius * radius);
  if (h < 0) return Infinity;
  const t = -b - Math.sqrt(h);
  return t >= 0 ? t : Infinity;
}

/**
 * How far along the ray (unit `dir`) it enters the capsule with axis `a`–`b`, or -1 if it
 * doesn't within `maxDistance`. A start inside is 0.
 */
export function rayCapsule(
  origin: Vector3, dir: Vector3, maxDistance: number, a: Vector3, b: Vector3, radius: number,
): number {
  if (distanceToSegment(origin, a, b) <= radius) return 0;
  let best = Math.min(raySphere(origin, dir, a, radius), raySphere(origin, dir, b, radius));

  // The side of the cylinder between the two caps.
  _ab.copy(b).sub(a);
  _ap.copy(origin).sub(a);
  const baba = _ab.lengthSq();
  const bard = _ab.dot(dir);
  const baoa = _ab.dot(_ap);
  const qa = baba - bard * bard;
  if (qa > EPSILON) {
    const qb = baba * dir.dot(_ap) - baoa * bard;
    const qc = baba * _ap.lengthSq() - baoa * baoa - radius * radius * baba;
    const h = qb * qb - qa * qc;
    if (h >= 0) {
      const t = (-qb - Math.sqrt(h)) / qa;
      const along = baoa + t * bard;
      if (t >= 0 && along > 0 && along < baba) best = Math.min(best, t);
    }
  }
  return best <= maxDistance ? best : -1;
}

/** Angle in radians between `dir` (unit) and the direction from `origin` to `point`. */
export function angleToPoint(origin: Vector3, dir: Vector3, point: Vector3): number {
  _ap.copy(point).sub(origin);
  const length = _ap.length();
  if (length < EPSILON) return 0;
  return Math.acos(Math.min(1, Math.max(-1, _ap.dot(dir) / length)));
}

/** How far up a body its chest is: where lines attach and homing moves aim. */
const CHEST_SHARE = 0.6;

export function chestOf(
  body: { readonly position: Vector3; readonly height: number }, out: Vector3,
): Vector3 {
  out.copy(body.position).y += body.height * CHEST_SHARE;
  return out;
}
