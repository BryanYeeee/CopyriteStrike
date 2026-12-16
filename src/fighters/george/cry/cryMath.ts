// Where Cry's patches fall (docs/characters/george-pig.md §8): a sunflower spread, deterministic.
const GOLDEN_ANGLE = (137.5 * Math.PI) / 180;

/** The i-th of n patches around the centre, as an offset in x and z (m). */
export function fountainOffset(
  i: number, n: number, radius: number, out: { x: number; z: number },
): { x: number; z: number } {
  const angle = i * GOLDEN_ANGLE;
  const r = radius * Math.sqrt((i + 0.5) / n);
  out.x = Math.cos(angle) * r;
  out.z = Math.sin(angle) * r;
  return out;
}

/** When the i-th of n patches appears, after the cast starts. */
export function fountainTime(i: number, n: number, castTime: number): number {
  return (castTime * (i + 1)) / (n + 1);
}
