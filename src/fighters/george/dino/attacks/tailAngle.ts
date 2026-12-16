// The tail's swing (docs/characters/george-pig.md §11.4): one pure angle, used by the sim's hit
// test and by the presentation, so the tail sweeps exactly where it hits.

/** The three combo steps, in order. */
export const COMBO_STEPS = ['chomp', 'tailL', 'tailR'] as const;
export type ComboStep = (typeof COMBO_STEPS)[number];

/**
 * The tail's angle (radians) from his front, positive toward his left, `progress` (0..1) of the
 * way through the active time. Tail L goes from his right (−arc/2) to his left (+arc/2); R back.
 * Other steps have no tail: 0.
 */
export function tailAngle(step: ComboStep, progress: number, arc: number): number {
  const p = Math.min(1, Math.max(0, progress));
  if (step === 'tailL') return -arc / 2 + arc * p;
  if (step === 'tailR') return arc / 2 - arc * p;
  return 0;
}

/** Whether `angle` lies in the sector swept between `a` and `b` (both within ±π). */
export function inSweptSector(angle: number, a: number, b: number): boolean {
  return angle >= Math.min(a, b) - 1e-9 && angle <= Math.max(a, b) + 1e-9;
}
