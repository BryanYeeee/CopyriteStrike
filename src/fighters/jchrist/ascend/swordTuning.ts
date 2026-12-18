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
    spinRateMax: num('Spin top speed', 4, 1, 8, 0.1, 'rev/s', { hint: 'The ground top, fully ramped' }),
    spinRampTime: num('Spin ramp time', 2, 0.2, 8, 0.1, 's'),
    spinRunSpeed: num('Spin run speed', 11, 2, 40, 0.5, 'm/s'),
    spinTopSpeed: num('Spin top run speed', 17, 2, 40, 0.5, 'm/s'),
    spinAccel: num('Spin acceleration', 20, 1, 100, 1, 'm/s²'),
    spinDecel: num('Spin braking', 4, 0.5, 60, 0.5, 'm/s²', { hint: 'Low: he slides' }),
    spinTurnGrip: num('Spin turn grip', 12, 0.5, 60, 0.5, 'm/s²'),
    spinHover: num('Spin hover', 0.25, 0, 1, 0.01, 'm', { hint: 'Looks only' }),
    spinWobble: num('Spin wobble', 8, 0, 25, 0.5, 'deg', { hint: 'Looks only' }),
    flipRate: num('Flip speed', 1.5, 0.5, 6, 0.1, 'rev/s'),
    flipRateMax: num('Flip top speed', 3, 0.5, 8, 0.1, 'rev/s'),
    flipGravity: num('Flip gravity', 0.85, 0.2, 1.5, 0.05, '×'),
    flipBlendTime: num('Top to flip blend', 0.2, 0.02, 1, 0.01, 's'),
    flipDamage: num('Flip damage', 5, 0, 30, 0.5, '%'),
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
