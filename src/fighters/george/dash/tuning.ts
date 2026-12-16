import { defineSection, num, type SectionValues } from '../../../config/params';

export const dashSection = defineSection({
  id: 'dash', label: 'Backflip Dash (2)', scope: 'fighter', order: 56, collapsed: true,
  params: {
    dashStartup: num('Backflip time', 0.3, 0.1, 0.8, 0.01, 's'),
    dashFlipHop: num('Flip hop', 5, 0, 12, 0.5, 'm/s'),
    dashKeepHorizontal: num('Keep horizontal', 0.2, 0, 1, 0.05, '×'),
    dashBounce: num('Belly bounce', 4, 0, 12, 0.5, 'm/s'),
    dashAirStartup: num('Air startup', 0.06, 0, 0.3, 0.01, 's'),
    dashSpeed: num('Speed', 32, 5, 60, 0.5, 'm/s'),
    dashAirSpeed: num('Air speed', 28, 5, 60, 0.5, 'm/s'),
    dashEndSpeed: num('End speed', 26, 5, 60, 0.5, 'm/s'),
    dashDuration: num('Jet time', 0.45, 0.1, 1.5, 0.01, 's'),
    dashSteer: num('Steering', 90, 0, 360, 5, '°/s'),
    dashGravityScale: num('Gravity during the jet', 0.15, 0, 1, 0.01, '×'),
    dashPitchMin: num('Pitch min', -15, -60, 0, 1, '°'),
    dashPitchMax: num('Pitch max', 35, 0, 80, 1, '°'),
    dashHitRadius: num('Hit radius', 2.2, 0.2, 5, 0.05, 'm'),
    dashDamage: num('Damage', 9, 0, 40, 0.5, '%'),
    dashBaseKnockback: num('Knockback', 26, 0, 40, 0.5, 'm/s'),
    dashKnockbackGrowth: num('Knockback growth', 2.2, 0, 3, 0.05, 'm/s per %'),
    dashLaunchAngle: num('Launch angle', 30, 0, 80, 1, '°'),
    dashRebound: num('Rebound', 6, 0, 20, 0.5, 'm/s'),
    dashRecovery: num('Recovery', 0.3, 0, 1, 0.01, 's'),
    dashCooldown: num('Cooldown', 0.6, 0, 20, 0.1, 's'),
  },
});

export type DashTuning = SectionValues<typeof dashSection>;
