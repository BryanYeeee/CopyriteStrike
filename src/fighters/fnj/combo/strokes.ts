// Stroke tables (docs/characters/f-and-j.md §9, §10). Times in seconds at normal speed.
import type { PairId } from '../arsenal/pairs';

export interface Stroke {
  readonly windup: number;
  /** Contact lands at the end of the strike. */
  readonly strike: number;
  readonly recovery: number;
  readonly damage: number;
  readonly base: number;
  readonly growth: number;
  readonly angle: number;
}

type Knock = readonly [base: number, growth: number, angle: number];
/** Barely pushes, so the enemy stays in reach. */
export const POKE: Knock = [1, 3, 15];

function stroke(windup: number, strike: number, recovery: number, damage: number, [base, growth, angle] = POKE): Stroke {
  return { windup, strike, recovery, damage, base, growth, angle };
}

export const contactAt = (s: Stroke): number => s.windup + s.strike;
export const lengthOf = (s: Stroke): number => s.windup + s.strike + s.recovery;

const NIGHT: readonly Stroke[] = [
  stroke(0.08, 0.06, 0.1, 2), // rising diagonal
  stroke(0.06, 0.06, 0.1, 2), // backhand cut
  stroke(0.09, 0.08, 0.12, 2.5), // spinning flat slash
  stroke(0.07, 0.06, 0.1, 2), // rip up
  stroke(0.08, 0.07, 0.12, 3), // crossing X cut
  stroke(0.13, 0.09, 0.22, 5, [8, 24, 35]), // leaping spin finisher
];
const DEMON: readonly Stroke[] = [
  stroke(0.42, 0.14, 0.36, 11, [3, 8, 15]), // wide sweep, right to left
  stroke(0.38, 0.14, 0.38, 12, [3, 8, 15]), // backswing, a step in
  stroke(0.48, 0.13, 0.42, 16, [5, 4, 75]), // overhead crash that pops them up
];
/** Right diagonal, left diagonal, flat sweep, overhead lash. The tip's own numbers are tuned. */
const GRASS: readonly Stroke[] = [
  stroke(0.16, 0.12, 0.2, 4), stroke(0.16, 0.12, 0.2, 4), stroke(0.16, 0.12, 0.2, 4), stroke(0.16, 0.12, 0.2, 4),
];
/** J's flurry, the same in every shape (§10). */
const FLURRY: readonly Stroke[] = [
  stroke(0.09, 0.07, 0.12, 2.5), // stretch jab, left
  stroke(0.09, 0.07, 0.12, 2.5), // stretch jab, right
  stroke(0.13, 0.09, 0.16, 3.5), // giant slap
  stroke(0.14, 0.09, 0.18, 4), // long-leg roundhouse
  stroke(0.18, 0.1, 0.26, 6, [7, 20, 35]), // double fists from above
];

export const F_STROKES: Readonly<Record<PairId, readonly Stroke[]>> = { grass: GRASS, night: NIGHT, demon: DEMON };
export const J_STROKES = FLURRY;

/** Names a stroke for the presenters. `free`: at nobody, so its aim turns with the body. */
export const strokeCue = (set: string, index: number, free: boolean): string => set + index + (free ? '-free' : '');
