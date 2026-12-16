import { defineSection, num, type SectionValues } from '../../../../config/params';

export const dinoSmashSection = defineSection({
  id: 'dinoSmash', label: 'Dinosaur smash jump (Space)', scope: 'fighter', order: 60, collapsed: true,
  params: {
    smashChargeTime: num('Charge time', 0.9, 0.2, 3, 0.05, 's', { hint: 'Hold Space; release to leap' }),
    smashMinVelocity: num('Tap jump velocity', 16, 3, 60, 0.5, 'm/s'),
    smashMaxVelocity: num('Full charge velocity', 56, 5, 120, 0.5, 'm/s'),
    smashForward: num('Forward leap', 22, 0, 80, 0.5, 'm/s', { hint: 'At full charge, toward the move keys or his facing' }),
    smashMoveScale: num('Brake while charging', 6, 0, 30, 0.5, '1/s'),
    smashHopCharge: num('Hop slam charge', 0.2, 0, 1, 0.05, '', { hint: 'Each stomp-run landing slams as if this charged' }),
    smashMinAir: num('Min air time for a slam', 0.2, 0, 1, 0.01, 's'),
    smashMinRadius: num('Tap slam radius', 12, 1, 60, 0.5, 'm'),
    smashRadius: num('Full slam radius', 36, 1, 100, 0.5, 'm'),
    smashMinDamage: num('Tap slam damage', 5, 0, 40, 0.5, '%'),
    smashDamage: num('Full slam damage', 26, 0, 60, 0.5, '%'),
    smashBaseKnockback: num('Slam knockback', 20, 0, 60, 0.5, 'm/s'),
    smashKnockbackGrowth: num('Slam growth', 1.4, 0, 3, 0.05, 'm/s per %'),
    smashLaunchAngle: num('Slam launch angle', 60, 0, 85, 1, '°'),
    smashEdge: num('Slam edge', 0.4, 0, 1, 0.05, '×', { hint: 'Strength share at the rim' }),
  },
});

export type DinoSmashTuning = SectionValues<typeof dinoSmashSection>;
