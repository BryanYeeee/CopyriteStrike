import { defineSection, num, type SectionValues } from '../../../config/params';

export const grillSection = defineSection({
  id: 'grill', label: 'Heat vision (carrying)', scope: 'fighter', order: 59, collapsed: true,
  params: {
    grillStop: num('Stop time', 0.25, 0.05, 1, 0.01, 's'),
    grillTime: num('Longest burn', 2, 0.5, 6, 0.1, 's'),
    grillTick: num('Burn every', 0.1, 0.03, 0.5, 0.01, 's'),
    grillTickDamage: num('Damage a burn', 1.2, 0, 10, 0.1, '%'),
    grillBlast: num('Blast beam', 0.25, 0.05, 1, 0.01, 's'),
    grillLaunchBase: num('Blast base knockback', 18, 0, 60, 0.5, 'm/s'),
    grillLaunchGrowth: num('Blast growth', 47.5, 0, 120, 0.5, 'm/s'),
  },
});
export type GrillTuning = SectionValues<typeof grillSection>;
