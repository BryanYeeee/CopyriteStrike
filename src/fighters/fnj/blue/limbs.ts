/** The flurry's round, in order. The last one is the finisher. */
export const LIMBS = ['fistR', 'tail', 'fistL', 'bite', 'wing', 'foot', 'headbutt', 'spin'] as const;
export type Limb = (typeof LIMBS)[number];

/** With nobody near: which way each goes, from dead ahead toward his left, and up (rad). Spread, so none hides behind him. */
export const SPREAD: readonly (readonly [yaw: number, up: number])[] = [
  [-0.75, 0.15], [0.95, 0.1], [0.75, 0.2], [0, 0.45], [-0.4, -0.1], [-0.95, 0.35], [0.3, 0.5], [0, 0],
];
