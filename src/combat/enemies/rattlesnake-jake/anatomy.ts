// How big Rattlesnake Jake is, measured in M-Men and in arenas, and the shape of a slice of him. Pure.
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

/** Where the ammunition belts are wound, in metres behind the head. */
export const BELTS: readonly number[] = Array.from({ length: 8 }, (_, i) => 48 + i * 30);
/** The last of the tail stands up with the gun on its end (m). */
export const STALK = 46;
/** The tail gun's length and its thickest radius (m). */
export const GUN = 24, GUN_RADIUS = 2.7;
/**
 * A slice of him is a rounded square: flat enough on top to stand on, flat enough below to lie
 * still. This is its flat part and its rounding, in radii.
 */
export const FLAT = 0.36, ROUND = 0.6;
/** The axis rides this share of a radius off the ground: the belly spreads a little. */
export const RIDE = 0.93;

const { smoothstep } = MathUtils;

/** The body's radius `back` metres behind the head: a neck, a long trunk and a thick tail. */
export function radiusAt(back: number): number {
  const neck = 0.76 + 0.24 * smoothstep(back, 6, 60);
  return BODY * neck * (1 - 0.73 * smoothstep(back, 205, LENGTH - 20));
}

/** Where the tail starts to stand up (m behind the head). */
export const FOOT = LENGTH - STALK;

/** How far below the middle of his head his open mouth bites (in heads). */
export const MOUTH = 1.05;

/**
 * Just ahead of the stalk he lies this deep in the sand (m), so his back is a ramp low enough to hop
 * onto and walk up. This is how deep he lies `back` metres behind the head.
 */
const DIP = 2.9;
export const dipAt = (back: number): number => DIP * smoothstep(back, FOOT - 64, FOOT - 14) * (1 - smoothstep(back, FOOT + 9, FOOT + 24));

/** The stalk's shape, a step a metre: how far along the ground and up each point of it is. */
const run = new Float64Array(STALK + 2), up = new Float64Array(STALK + 2);
for (let i = 1; i < run.length; i++) {
  const lean = 1.45 * smoothstep(i, 8, 26);
  run[i] = run[i - 1]! + Math.cos(lean);
  up[i] = up[i - 1]! + Math.sin(lean);
}
const along = (table: Float64Array, u: number): number => {
  const i = Math.min(Math.floor(u), STALK);
  return table[i]! + (table[i + 1]! - table[i]!) * (u - i);
};
export const stalkRun = (u: number): number => along(run, u);
export const stalkUp = (u: number): number => along(up, u);
/** How much ground the whole snake covers (m). */
export const FOOTPRINT = FOOT + run[STALK]!;
