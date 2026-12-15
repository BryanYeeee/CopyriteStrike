import { defineSection, int, num, type SectionValues } from '../../../config/params';

export const webShooterSection = defineSection({
  id: 'webShooter', label: 'Web shooter', scope: 'fighter', order: 53, collapsed: false,
  params: {
    fireRate: num('Fire rate', 10, 1, 30, 1, '1/s'),
    shotFaceTime: num('Keep facing shot', 0.35, 0, 2, 0.05, 's', { hint: 'After the last web' }),
    webSpeed: num('Web speed', 70, 20, 200, 1, 'm/s'),
    webStraightTime: num('Straight flight', 0.25, 0, 1, 0.01, 's'),
    webDropGravity: num('Fall-off gravity', 30, 0, 90, 1, 'm/s²'),
    webLifetime: num('Lifetime', 1.6, 0.2, 5, 0.1, 's'),
    webRadius: num('Web radius', 0.15, 0.05, 0.5, 0.01, 'm'),
    webDamage: num('Damage', 1.5, 0, 10, 0.5, '%'),
    webBaseKnockback: num('Knockback', 3, 0, 10, 0.5, 'm/s'),
    webKnockbackGrowth: num('Knockback growth', 1.5, 0, 10, 0.5, 'm/s'),
    webLaunchAngle: num('Launch angle', 15, 0, 90, 1, 'deg'),
    spreadCount: int('Spread webs', 5, 1, 11),
    spreadAngle: num('Spread angle', 40, 0, 120, 1, 'deg'),
    spreadTiming: num('Spread timing', 0.8, 0, 1, 0.05, '× flip', { hint: 'When in the flip it fires' }),
    spreadDamage: num('Spread damage', 3, 0, 10, 0.5, '%'),
    spreadBaseKnockback: num('Spread knockback', 3, 0, 15, 0.5, 'm/s'),
    spreadKnockbackGrowth: num('Spread growth', 4, 0, 20, 0.5, 'm/s'),
    spreadLaunchAngle: num('Spread angle up', 25, 0, 90, 1, 'deg'),
  },
});

export type WebShooterTuning = SectionValues<typeof webShooterSection>;
