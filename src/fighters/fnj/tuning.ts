import { defineSection, num, type SectionValues } from '../../config/params';

export const swapSection = defineSection({
  id: 'swap', label: 'Swap (1)', scope: 'fighter', order: 50, collapsed: true,
  params: {
    swapTime: num('Walk to switch', 0.46, 0.2, 0.9, 0.02, 's', { applies: 'next-action' }),
  },
});
export type SwapTuning = SectionValues<typeof swapSection>;

export const comboSection = defineSection({
  id: 'combo', label: 'Combo (LMB)', scope: 'fighter', order: 51, collapsed: true,
  params: {
    markTime: num('Mark lasts', 4, 1, 10, 0.25, 's'),
    windup: num('Windup', 0.15, 0.08, 0.4, 0.01, 's', { applies: 'next-action' }),
    delay: num('Partner windup', 0.32, 0.05, 0.7, 0.01, 's', { applies: 'next-action' }),
    recovery: num('Recovery', 0.22, 0.12, 0.6, 0.01, 's', { applies: 'next-action' }),
    swordReach: num('Sword reach', 2.25, 1, 4, 0.05, 'm'),
    fistReach: num('Punch reach', 3.65, 1, 7, 0.05, 'm'),
    swordDamage: num('Slash damage', 5, 0, 25, 0.5, '%'),
    fistDamage: num('Punch damage', 6, 0, 25, 0.5, '%'),
    setupSpeed: num('Opening hit knockback', 1, 0, 10, 0.25, 'm/s'),
    base: num('Base knockback', 5, 0, 25, 0.5, 'm/s'),
    growth: num('Knockback growth', 13, 0, 50, 0.5, 'm/s'),
    angle: num('Launch angle', 22, 0, 90, 1, '°'),
  },
});
export type ComboTuning = SectionValues<typeof comboSection>;
