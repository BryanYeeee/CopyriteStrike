// Sword and shape always change together (docs/characters/f-and-j.md §1).
import { BALL, BAT, CLEAVER, HAMMER, SABRE, WHIP } from '../icons';

export const PAIRS = [
  { id: 'grass', sword: 'Briar whip', shape: 'Spiky ball', tint: '#8fe08a', spark: 0x7fdc6e, swordIcon: WHIP, shapeIcon: BALL },
  { id: 'night', sword: 'Dusk sabre', shape: 'Hammer', tint: '#a9a4ff', spark: 0x8d86ff, swordIcon: SABRE, shapeIcon: HAMMER },
  { id: 'demon', sword: 'Cinder cleaver', shape: 'Bat', tint: '#ff8250', spark: 0xff5a26, swordIcon: CLEAVER, shapeIcon: BAT },
] as const;

export type Pair = typeof PAIRS[number];
export type PairId = Pair['id'];

export function findPair(id: string | undefined): Pair | undefined {
  return PAIRS.find((p) => p.id === id);
}
