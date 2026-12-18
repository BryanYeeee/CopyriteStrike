// The fountain's hit volume (docs/characters/j-christ.md §5.1): a vertical cylinder from a little
// below the burst point up to the column's top. Pure, so it can be tested.

/** How far below the burst point the cylinder reaches. */
export const FOUNTAIN_FLOOR = 0.5;

export interface Column {
  /** Burst point and the column's horizontal radius and height. */
  x: number; y: number; z: number; radius: number; height: number;
}

/**
 * The horizontal distance from the burst axis to a target capsule (feet at `feetY`, `height`
 * tall, `radius` wide), or -1 when it is outside the cylinder.
 */
export function fountainDistance(
  c: Column, tx: number, feetY: number, tz: number, height: number, radius: number,
): number {
  if (feetY > c.y + c.height || feetY + height < c.y - FOUNTAIN_FLOOR) return -1;
  const d = Math.max(0, Math.hypot(tx - c.x, tz - c.z) - radius);
  return d <= c.radius ? d : -1;
}

/** Targets in the inner half of the radius are thrown up the column. */
export function inInnerHalf(distance: number, radius: number): boolean {
  return distance < radius * 0.5;
}
