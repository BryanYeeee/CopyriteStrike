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
    chopMoveScale: num('Held-chop move speed', 0.5, 0.1, 1, 0.05, '×', { hint: 'Run and sprint speed while LMB is held' }),
    chopRampTime: num('Chop ramp time', 3, 0.5, 10, 0.1, 's', { hint: 'Holding LMB speeds the combo up over this long' }),
    chopSpeedMax: num('Chop top speed', 1.8, 1, 3, 0.05, '×'),
    slamImpactRadius: num('Slam impact radius', 2.5, 0.5, 8, 0.1, 'm'),
    slamImpactDamage: num('Slam impact damage', 10, 0, 40, 0.5, '%'),
    slamLineLength: num('Slam line length', 9, 0, 20, 0.5, 'm'),
    slamLineSpeed: num('Slam line speed', 30, 5, 80, 1, 'm/s'),
    slamLineWidth: num('Slam line width', 1.6, 0.4, 5, 0.1, 'm'),
    slamLineDamage: num('Slam line damage', 7, 0, 40, 0.5, '%'),
    slamLineLaunch: num('Slam line knockback', 9, 0, 30, 0.5, 'm/s'),
    slamChargeTime: num('Air charge time', 0.5, 0.1, 3, 0.05, 's', { hint: 'Overhead charge, in the air' }),
  },
});

export type SwordTuning = SectionValues<typeof swordSection>;
