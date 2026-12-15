import { defineSection, num, type SectionValues } from '../../../config/params';

export const breakdanceSection = defineSection({
  id: 'breakdance', label: 'Breakdance (3, hold)', scope: 'fighter', order: 55, collapsed: false,
  params: {
    windmillRate: num('Windmill rate', 1.6, 0.5, 4, 0.1, 'rev/s'),
    pageInterval: num('Page interval', 0.06, 0.02, 0.5, 0.01, 's'),
    pageSpeed: num('Page speed', 16, 3, 50, 0.5, 'm/s'),
    pageSpread: num('Page spread', 25, 0, 90, 1, 'deg'),
    pageLift: num('Page lift', 8, -30, 45, 1, 'deg'),
    pageGravity: num('Page gravity', 3, 0, 30, 0.5, 'm/s²'),
    pageLifetime: num('Page lifetime', 0.8, 0.1, 3, 0.05, 's'),
    pageRadius: num('Page size', 0.25, 0.05, 1, 0.05, 'm'),
    pageDamage: num('Page damage', 1.2, 0, 10, 0.1, '%'),
    pageBaseKnockback: num('Page knockback', 3, 0, 20, 0.5, 'm/s'),
    pageKnockbackGrowth: num('Page growth', 0.3, 0, 20, 0.1, 'm/s'),
    pageLaunchAngle: num('Page launch angle', 20, 0, 90, 1, 'deg'),
    breakdanceMoveSpeed: num('Drift speed', 1.5, 0, 6, 0.1, 'm/s'),
    breakdanceMaxTime: num('Longest spin', 4, 0, 15, 0.5, 's', { hint: '0 = no limit' }),
    breakdanceRecovery: num('Getting up', 0.2, 0, 1, 0.05, 's'),
    breakdanceCooldown: num('Cooldown', 2.5, 0, 15, 0.1, 's'),
  },
});

export type BreakdanceTuning = SectionValues<typeof breakdanceSection>;
