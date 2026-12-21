import { defineSection, num, type SectionValues } from '../../../config/params';

export const carrySection = defineSection({
  id: 'carry', label: 'Carry', scope: 'fighter', order: 56, collapsed: true,
  params: {
    carryReach: num('Held ahead of him', 1.1, 0.3, 3, 0.05, 'm'),
    launchDamage: num('Launch punch damage', 7, 0, 30, 0.5, '%'),
    launchBase: num('Launch base knockback', 16, 0, 60, 0.5, 'm/s'),
    launchGrowth: num('Launch growth', 26.5, 0, 80, 0.5, 'm/s'),
    throwAngle: num('Throw angle', 80, 0, 90, 1, '°'),
    throwSpeed: num('Throw speed', 22, 0, 60, 0.5, 'm/s'),
    throwDamage: num('Throw damage', 3, 0, 30, 0.5, '%'),
  },
});
export type CarryTuning = SectionValues<typeof carrySection>;
