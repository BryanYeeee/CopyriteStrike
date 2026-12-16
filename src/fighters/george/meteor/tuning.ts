import { defineSection, int, num, type SectionValues } from '../../../config/params';

export const meteorSection = defineSection({
  id: 'meteor', label: 'Cookie Meteor (3)', scope: 'fighter', order: 57, collapsed: true,
  params: {
    meteorCastTime: num('Cast time', 0.55, 0.2, 1.5, 0.01, 's'),
    meteorTargetRange: num('Target range', 30, 5, 60, 1, 'm'),
    meteorTargetAngle: num('Target angle', 35, 5, 90, 1, '°'),
    meteorDefaultDistance: num('Default distance', 14, 2, 40, 0.5, 'm', { hint: 'With no target, how far ahead' }),
    meteorHeight: num('Start height', 18, 4, 50, 0.5, 'm'),
    meteorSlant: num('Slant', 6, 0, 20, 0.5, 'm', { hint: 'How far back toward him it starts' }),
    meteorFallSpeed: num('Fall speed', 35, 8, 80, 0.5, 'm/s'),
    meteorLockTime: num('Lock time', 0.3, 0, 1, 0.01, 's', { hint: 'Before arrival it stops following' }),
    meteorSize: num('Size', 2.4, 0.5, 6, 0.1, 'm'),
    meteorBlastRadius: num('Blast radius', 4.5, 1, 12, 0.1, 'm'),
    meteorDamage: num('Damage', 12, 0, 50, 0.5, '%'),
    meteorEdge: num('Edge strength', 0.4, 0, 1, 0.05, '×'),
    meteorBaseKnockback: num('Knockback', 11, 0, 40, 0.5, 'm/s'),
    meteorKnockbackGrowth: num('Knockback growth', 1.1, 0, 3, 0.05, 'm/s per %'),
    meteorLaunchAngle: num('Launch angle', 60, 0, 85, 1, '°'),
    meteorCooldown: num('Cooldown', 0.5, 0, 30, 0.1, 's'),
    meteorFragments: int('Fragments', 10, 0, 24, undefined, { hint: 'Looks only' }),
  },
});

export type MeteorTuning = SectionValues<typeof meteorSection>;
