import { defineSection, num, type SectionValues } from '../../../config/params';

export const webTetherSection = defineSection({
  id: 'webTether', label: 'Enemy tether and kick', scope: 'fighter', order: 52, collapsed: false,
  params: {
    tetherTargetAngle: num('Target cone', 10, 1, 30, 1, 'deg', { hint: 'Around the crosshair' }),
    tetherRange: num('Tether range', 45, 5, 100, 1, 'm'),
    tetherBreakDistance: num('Break distance', 60, 10, 150, 1, 'm'),
    tetherHoldDrag: num('Held drag', 4, 0, 20, 0.5, '1/s'),
    yankSpeed: num('Yank speed', 30, 5, 100, 1, 'm/s'),
    yankSpeedPerMetre: num('Yank speed per metre', 2.5, 0, 8, 0.1, '1/s', { hint: 'Added for distance' }),
    yankStopDistance: num('Yank stop distance', 1.3, 0.5, 4, 0.1, 'm', { hint: 'In front of you' }),
    yankPopUp: num('Yank arrival hop', 5, 0, 20, 0.5, 'm/s'),
    yankStun: num('Yank arrival stun', 0.35, 0, 1.5, 0.05, 's'),
    yankMaxTime: num('Max yank time', 0.8, 0.2, 3, 0.05, 's'),
    yankDamage: num('Yank damage', 4, 0, 30, 0.5, '%'),
    kickSpeed: num('Kick speed', 40, 10, 80, 1, 'm/s'),
    kickMaxTime: num('Max kick time', 0.8, 0.2, 3, 0.05, 's'),
    kickContactRange: num('Contact range', 0.6, 0, 2, 0.05, 'm'),
    kickDamage: num('Kick damage', 12, 0, 40, 0.5, '%'),
    kickBaseKnockback: num('Kick knockback', 9, 0, 40, 0.5, 'm/s'),
    kickKnockbackGrowth: num('Kick growth', 20, 0, 60, 0.5, 'm/s'),
    kickLaunchAngle: num('Kick angle up', 35, 0, 90, 1, 'deg'),
    kickBounceBack: num('Bounce back', 10, 0, 30, 0.5, 'm/s'),
    kickBounceUp: num('Bounce up', 12, 0, 30, 0.5, 'm/s'),
  },
});

export type WebTetherTuning = SectionValues<typeof webTetherSection>;
