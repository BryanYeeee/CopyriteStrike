// The book's hit area (docs/characters/j-christ.md §6.3): a flat disc around it, as long as the
// stretched book and as thick as it is big. Pure, so it can be tested.

/** The model's half length and half width in metres, at size 1. Body geometry, not tuning. */
export const MODEL_HALF_LENGTH = 0.14;
export const MODEL_HALF_WIDTH = 0.1;

/** The disc's radius: half the stretched length. */
export function discRadius(scale: number, length: number): number {
  return MODEL_HALF_LENGTH * scale * length;
}

/**
 * Whether a capsule (feet at `feetY`, `height` tall, `radius` wide, standing at tx, tz) touches a
 * horizontal disc centred on (cx, cy, cz) with the given radius and half thickness.
 */
export function discOverlaps(
  cx: number, cy: number, cz: number, radius: number, halfThickness: number,
  tx: number, feetY: number, tz: number, height: number, capsuleRadius: number,
): boolean {
  if (feetY > cy + halfThickness || feetY + height < cy - halfThickness) return false;
  return Math.hypot(tx - cx, tz - cz) <= radius + capsuleRadius;
}

/**
 * Where a straight step from A to B first enters a horizontal disc (centre c, radius, half
 * thickness): the fraction of the step, 0 to 1, or -1 if it never does. Pure.
 */
export function segmentDiscEntry(
  ax: number, ay: number, az: number, bx: number, by: number, bz: number,
  cx: number, cy: number, cz: number, radius: number, halfThickness: number,
): number {
  // The part of the step inside the slab.
  const dy = by - ay;
  let lo = 0;
  let hi = 1;
  if (Math.abs(dy) < 1e-9) {
    if (Math.abs(ay - cy) > halfThickness) return -1;
  } else {
    const t0 = (cy - halfThickness - ay) / dy;
    const t1 = (cy + halfThickness - ay) / dy;
    lo = Math.max(0, Math.min(t0, t1));
    hi = Math.min(1, Math.max(t0, t1));
    if (lo > hi) return -1;
  }
  // The part of the step inside the cylinder: |a0 + d t| <= radius.
  const px = ax - cx;
  const pz = az - cz;
  const dx = bx - ax;
  const dz = bz - az;
  const a = dx * dx + dz * dz;
  const c = px * px + pz * pz - radius * radius;
  if (a < 1e-12) return c <= 0 ? lo : -1;
  const half = (px * dx + pz * dz) / a;
  const disc = half * half - c / a;
  if (disc < 0) return -1;
  const root = Math.sqrt(disc);
  const enter = Math.max(lo, -half - root);
  return enter <= Math.min(hi, -half + root) ? enter : -1;
}
