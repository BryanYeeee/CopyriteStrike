export const SWORDS = [
  { name: 'Gold', tint: '#ffcf43', spark: 0xffc132 },
  { name: 'Green', tint: '#b6ed53', spark: 0x9bdf38 },
  { name: 'Red', tint: '#ff5962', spark: 0xff273c },
  { name: 'Purple', tint: '#c398ff', spark: 0xb37aff },
] as const;

export type Sword = typeof SWORDS[number];
