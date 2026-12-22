import { defineSection, num, type SectionValues } from '../../../config/params';

export const flankSection = defineSection({
  id: 'flank', label: 'Flank', scope: 'fighter', order: 55, collapsed: true,
  params: {
    flankRange: num('Range', 30, 5, 60, 1, 'm'),
    flankAssist: num('Aim assist', 20, 0, 30, 1, '°'),
    flankTime: num('Travel time', 0.2, 0.05, 0.6, 0.01, 's'),
    flankGap: num('Gap behind', 2.2, 0.5, 5, 0.1, 'm'),
    matchMax: num('Most speed matched', 30, 0, 60, 1, 'm/s'),
    primeTime: num('Prime time', 1, 0.2, 3, 0.05, 's'),
    primeReach: num('Smash reach', 5, 1, 10, 0.1, 'm'),
    smashDamage: num('Smash damage', 9, 0, 30, 0.5, '%'),
    smashBase: num('Smash base knockback', 20, 0, 60, 0.5, 'm/s'),
    smashGrowth: num('Smash growth', 66.5, 0, 80, 0.5, 'm/s'),
    smashFreeze: num('Smash hitstop', 0.1, 0, 0.3, 0.005, 's'),
    flankCooldown: num('Cooldown', 0.3, 0, 3, 0.05, 's'),
    camDelay: num('Camera delay', 0.06, 0, 0.5, 0.01, 's'),
    camTime: num('Camera turn time', 0.35, 0.05, 1.5, 0.01, 's'),
  },
});
export type FlankTuning = SectionValues<typeof flankSection>;
