// Sword and shape always change together (docs/characters/f-and-j.md §1).
import { SWORDS } from './swords';
import { BALL, BAT, CLEAVER, HAMMER, SABRE, WHIP } from '../icons';

const [, GREEN, RED, PURPLE] = SWORDS;

export const PAIRS = [
  { id: 'grass', sword: 'Grass sword', shape: 'Spiky ball', model: GREEN, tint: GREEN.tint, spark: GREEN.spark, swordIcon: WHIP, shapeIcon: BALL },
  { id: 'night', sword: 'Night sword', shape: 'Hammer', model: PURPLE, tint: PURPLE.tint, spark: PURPLE.spark, swordIcon: SABRE, shapeIcon: HAMMER },
  { id: 'demon', sword: 'Demon sword', shape: 'Bat', model: RED, tint: RED.tint, spark: RED.spark, swordIcon: CLEAVER, shapeIcon: BAT },
] as const;

export type Pair = typeof PAIRS[number];
export type PairId = Pair['id'];

export function findPair(id: string | undefined): Pair | undefined {
  return PAIRS.find((p) => p.id === id);
}
