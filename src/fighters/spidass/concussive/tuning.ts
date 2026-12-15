import { defineSection, int, num, type SectionValues } from '../../../config/params';

export const concussiveSection = defineSection({
  id: 'concussiveBlast', label: 'Concussive 360 (2)', scope: 'fighter', order: 55,
  collapsed: false,
  params: {
    cooldown: num('Cooldown', 5, 0, 20, 0.1, 's'),
    spinDuration: num('Spin time', 0.4, 0.1, 1.5, 0.01, 's'),
    ringWebCount: int('Ring webs', 12, 4, 24),
    ringWebSpeed: num('Ring web speed', 45, 10, 120, 1, 'm/s'),
    ringWebLifetime: num('Ring web life', 0.8, 0.1, 3, 0.05, 's'),
    ringWebRadius: num('Ring web radius', 0.3, 0.05, 1, 0.01, 'm'),
    ringWebDamage: num('Ring web damage', 3, 0, 15, 0.5, '%'),
    ringWebBaseKnockback: num('Ring knockback', 8, 0, 30, 0.5, 'm/s'),
    ringWebKnockbackGrowth: num('Ring growth', 14, 0, 40, 0.5, 'm/s'),
    ringWebLaunchAngle: num('Ring angle up', 30, 0, 90, 1, 'deg'),
    shockRadius: num('Shockwave radius', 4, 1, 15, 0.5, 'm'),
    shockDamage: num('Shockwave damage', 5, 0, 20, 0.5, '%'),
    shockBaseKnockback: num('Shock knockback', 12, 0, 40, 0.5, 'm/s'),
    shockKnockbackGrowth: num('Shock growth', 18, 0, 60, 0.5, 'm/s'),
    shockLaunchAngle: num('Shock angle up', 40, 0, 90, 1, 'deg'),
  },
});

export type ConcussiveTuning = SectionValues<typeof concussiveSection>;
