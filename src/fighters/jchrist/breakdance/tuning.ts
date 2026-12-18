import { defineSection, num, type SectionValues } from '../../../config/params';

export const breakdanceSection = defineSection({
  id: 'breakdance', label: 'Breakdance (3, hold)', scope: 'fighter', order: 55, collapsed: false,
  params: {
    windmillRate: num('Windmill rate', 1.6, 0.5, 4, 0.1, 'rev/s'),
    pageInterval: num('Page interval', 0.03, 0.02, 0.5, 0.01, 's', { hint: 'From him; the hovering book uses pages per turn' }),
    pageSpeed: num('Page speed', 16, 3, 50, 0.5, 'm/s'),
    pageSpread: num('Page spread', 25, 0, 90, 1, 'deg'),
    pageLift: num('Page lift', 8, -30, 45, 1, 'deg'),
    pageGravity: num('Page gravity', 3, 0, 30, 0.5, 'm/s²'),
    pageLifetime: num('Page lifetime', 0.8, 0.1, 3, 0.05, 's'),
    pageRadius: num('Page size', 0.4, 0.05, 1.5, 0.05, 'm', { hint: 'Times the book\'s blessing when it throws them' }),
    pagesPerTurn: num('Pages per book turn', 8, 1, 24, 1, '', { hint: 'From the hovering book, per revolution' }),
    pageMaxRate: num('Most pages a second', 60, 10, 120, 5, '/s', { hint: 'From the hovering book' }),
    pageSweepReach: num('Sweep reach', 4.5, 0, 15, 0.5, 'm', { hint: 'Blades hit what they pass, as well as pages' }),
    pageSweepDamage: num('Sweep damage', 1, 0, 10, 0.1, '%'),
    pageSweepRehit: num('Sweep re-hit', 0.25, 0.05, 1, 0.05, 's', { hint: 'Per target' }),
    airSpinRate: num('Air spin rate', 2, 0.5, 5, 0.1, 'rev/s'),
    airSpinGravity: num('Air spin gravity', 0.8, 0, 1.5, 0.05, '×'),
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
