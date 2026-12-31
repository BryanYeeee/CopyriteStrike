// How big a Basilisk is, measured in M-Men and in arenas. Pure.
import { MathUtils } from 'three';
import { bay, BAYS } from '../../../world/colosseum/layout';

/** M-Man, head to foot (m). */
const MMAN = 2.58;
/** The body's radius where it is thickest, and half the head's width (m). */
export const BODY = 3 * MMAN;
export const HEAD = 4 * MMAN;

let rim = 0;
for (let i = 0; i < BAYS; i++) rim += bay(i).length;
/** A third of the way round the arena wall (m), about 429. */
export const LENGTH = rim / 3;

/** Where the armour rings sit, in metres behind the head. */
export const RINGS: readonly number[] = Array.from({ length: 8 }, (_, i) => 48 + i * 37);
/** The axis rides this share of a radius off the ground: the belly spreads a little. */
export const RIDE = 0.94;
/** The blade on the end of the tail (m). */
export const BLADE = 30;

const { smoothstep } = MathUtils;

/** The body's radius `back` metres behind the head: a neck, a long trunk and a whip of a tail. */
export function radiusAt(back: number): number {
  const neck = 0.62 + 0.38 * smoothstep(back, 6, 60);
  return BODY * neck * (1 - 0.87 * smoothstep(back, 215, LENGTH));
}
