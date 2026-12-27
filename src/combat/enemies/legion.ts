export const LEGION_HEIGHT = 1.6;
export const legionNames = ['Legion General', 'Flame Warden', 'Azure Reaver'] as const;
export type Legion = typeof legionNames[number];

// Interleave the three silhouettes throughout the spawn order, independent of combat RNG.
const order = [0, 1, 0, 2];
export function legionType(index: number): Legion {
  return legionNames[order[index % order.length]];
}
