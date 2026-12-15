// How a blast's damage falls off. Pure and repeatable.

/** Full at the centre, `edgeFactor` of it at the rim. */
export function blastDamage(
  distance: number, radius: number, centre: number, edgeFactor: number,
): number {
  const t = radius > 0 ? Math.min(1, Math.max(0, distance / radius)) : 0;
  return centre * (1 + (edgeFactor - 1) * t);
}
