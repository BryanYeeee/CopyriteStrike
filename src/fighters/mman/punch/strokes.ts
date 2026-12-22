// The six strokes and their timing curve (docs/characters/m-man.md §7). Pure.

export interface Stroke {
  readonly label: string;
  readonly hand: 'L' | 'R';
  readonly shape: 'straight' | 'uppercut' | 'hook';
  readonly windup: number;
  readonly strike: number;
  readonly recovery: number;
  readonly damage: number;
  readonly base: number;
  readonly growth: number;
  readonly angle: number;
  /** How far the hit turns from the aim (degrees, positive to his right). */
  readonly turn: number;
}

const stroke = (
  label: string, hand: 'L' | 'R', shape: Stroke['shape'],
  [windup, strike, recovery]: [number, number, number],
  [damage, base, growth, angle]: [number, number, number, number], turn = 0,
): Stroke => ({ label, hand, shape, windup, strike, recovery, damage, base, growth, angle, turn });

export const STROKES: readonly Stroke[] = [
  stroke('Left jab', 'L', 'straight', [0.13, 0.1, 0.22], [2, 3, 7.5, 10]),
  stroke('Right cross', 'R', 'straight', [0.14, 0.1, 0.22], [2.5, 3, 9.5, 10]),
  stroke('Big uppercut', 'L', 'uppercut', [0.2, 0.13, 0.28], [5, 9, 23, 75]),
  stroke('Right uppercut', 'R', 'uppercut', [0.17, 0.12, 0.26], [4, 7, 19, 65]),
  stroke('Left hook', 'L', 'hook', [0.16, 0.12, 0.25], [3.5, 6, 17, 20], 50),
  stroke('Right hook', 'R', 'hook', [0.18, 0.13, 0.34], [5, 12, 34, 25], -50),
];
export const BIG_UPPERCUT = 2;
/** The last of the six: off the ground it spikes them down, for the floor bounce. */
export const FINISHER = 5;
/** How far the fist draws back in the windup, and carries past on contact. */
export const PULL = 0.3;
const OVERSHOOT = 0.12;
/** Share of the recovery the arm stays out before it comes home. */
const HELD = 0.3;

/**
 * The punching arm at `time` into a stroke: 0 on guard, −PULL wound up, 1 at full reach (on
 * contact). It accelerates into the hit, hangs out there, then eases home.
 */
export function extension(time: number, windup: number, strike: number, recovery: number): number {
  if (time <= 0) return 0;
  if (time < windup) return -PULL * Math.sin((time / windup) * (Math.PI / 2));
  if (time < windup + strike) {
    const p = (time - windup) / strike;
    return -PULL + (1 + PULL) * p * p;
  }
  const q = Math.min(1, (time - windup - strike) / recovery);
  if (q < HELD) return 1 + OVERSHOOT * Math.sin((q / HELD) * (Math.PI / 2));
  const r = (q - HELD) / (1 - HELD);
  return (1 + OVERSHOOT) * (1 - r * r * (3 - 2 * r));
}
