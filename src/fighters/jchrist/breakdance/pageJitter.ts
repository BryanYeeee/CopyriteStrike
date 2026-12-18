// Where each page goes: the same every time, from the page's number (docs/characters/j-christ.md §9). Pure.

/** A repeatable value in [-0.5, 0.5) for page `i`. */
export function pageNoise(i: number): number {
  return ((i * 0.618) % 1) - 0.5;
}

/** Yaw jitter, in degrees, within ±spread/2. */
export function yawJitter(i: number, spreadDeg: number): number {
  return pageNoise(i) * spreadDeg;
}

/** Elevation jitter, in degrees: half of the yaw's. */
export function elevationJitter(i: number, spreadDeg: number): number {
  return pageNoise(i) * spreadDeg * 0.5;
}
