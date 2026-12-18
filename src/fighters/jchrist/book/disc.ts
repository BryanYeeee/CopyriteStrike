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
