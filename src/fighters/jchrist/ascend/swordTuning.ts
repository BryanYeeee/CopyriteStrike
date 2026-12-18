import { defineSection, num, type SectionValues } from '../../../config/params';

/** The Holy Sword's own numbers (docs/characters/j-christ.md §9.9). Later tasks add to it. */
export const swordSection = defineSection({
  id: 'sword', label: 'Holy Sword (4)', scope: 'fighter', order: 55, collapsed: false,
  params: {
    swordScale: num('Sword scale', 1.5, 1, 3, 0.05, '×', { hint: 'Looks only' }),
    swordJumpVelocity: num('Jump velocity', 14, 3, 40, 0.1, 'm/s', { hint: 'While the sword is drawn' }),
    swordAirJumpVelocity: num('Air jump velocity', 14, 3, 40, 0.1, 'm/s'),
    swordGravity: num('Gravity', 13, 5, 100, 0.5, 'm/s²', { hint: 'Hangier, to leave time for the charge' }),
    swordSprintBoost: num('Sprint-jump boost', 2.5, 0, 12, 0.1, 'm/s', { hint: 'Extra upward speed, and the orbs' }),
    slamChargeTime: num('Air charge time', 0.5, 0.1, 3, 0.05, 's', { hint: 'Overhead charge, in the air' }),
  },
});

export type SwordTuning = SectionValues<typeof swordSection>;
