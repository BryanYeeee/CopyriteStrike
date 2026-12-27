/** The flurry's round, in order. The last one is the finisher. */
export const LIMBS = ['fistR', 'tail', 'fistL', 'bite', 'wing', 'foot', 'headbutt', 'spin'] as const;
export type Limb = (typeof LIMBS)[number];
