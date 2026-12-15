import { defineSection, num, type SectionValues } from '../../../config/params';

export const electricWebSection = defineSection({
  id: 'electricWeb', label: 'Electric web (1)', scope: 'fighter', order: 54, collapsed: false,
  params: {
    cooldown: num('Cooldown', 2.5, 0, 15, 0.1, 's'),
    electricRange: num('Range', 60, 5, 150, 1, 'm'),
    webTravelTime: num('Web travel time', 0.12, 0, 0.6, 0.01, 's', { hint: 'Before the shock' }),
    webTouchRadius: num('Web touch radius', 0.5, 0, 2, 0.05, 'm'),
    electricDamage: num('Damage', 8, 0, 30, 0.5, '%'),
    electricBaseKnockback: num('Knockback', 3, 0, 20, 0.5, 'm/s'),
    electricKnockbackGrowth: num('Knockback growth', 8, 0, 30, 0.5, 'm/s'),
    electricLaunchAngle: num('Launch angle', 20, 0, 90, 1, 'deg'),
    electricStun: num('Stun', 0.6, 0, 3, 0.05, 's'),
  },
});

export type ElectricWebTuning = SectionValues<typeof electricWebSection>;
