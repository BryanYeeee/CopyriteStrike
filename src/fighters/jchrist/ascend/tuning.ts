import { defineSection, num, type SectionValues } from '../../../config/params';

export const ascendSection = defineSection({
  id: 'ascend', label: 'Ascend and sword (4)', scope: 'fighter', order: 54, collapsed: false,
  params: {
    ascendStartup: num('Startup', 0.12, 0, 0.5, 0.01, 's'),
    ascendKeepHorizontal: num('Keep horizontal', 0.15, 0, 1, 0.01, '×', { hint: 'Share of his speed kept' }),
    ascendLaunchSpeed: num('Launch speed', 12, 0, 40, 0.5, 'm/s'),
    ascendRiseSpeed: num('Rise speed', 18, 5, 40, 0.5, 'm/s'),
    ascendRiseAccel: num('Rise acceleration', 60, 5, 200, 1, 'm/s²'),
    ascendDuration: num('Rise time', 0.7, 0.1, 2, 0.05, 's'),
    ascendDrift: num('Drift acceleration', 8, 0, 40, 0.5, 'm/s²'),
    ascendDriftMax: num('Drift speed', 3, 0, 15, 0.25, 'm/s'),
    ascendRecovery: num('Recovery', 0.35, 0, 1.5, 0.05, 's'),
    ascendCooldown: num('Cooldown', 6, 0, 20, 0.5, 's'),
    swordReach: num('Sword reach', 5.5, 2, 9, 0.05, 'm'),
    chopTime: num('Chop duration', 0.60, 0.25, 1.2, 0.01, 's'),
    chopStep: num('Chop step', 0.52, 0, 1, 0.01, 'm'),
    comboWindow: num('Follow-up window', 0.32, 0, 1, 0.01, 's'),
    chopArc: num('Chop arc', 116, 20, 180, 1, 'deg'),
    chopDamage: num('Chop damage', 8, 0, 40, 0.5, '%'),
    chopLaunch: num('Chop knockback', 1.4, 0, 15, 0.1, 'm/s'),
    finisherDamage: num('Finisher damage', 16, 0, 60, 0.5, '%'),
    finisherLaunch: num('Finisher knockback', 12, 0, 40, 0.5, 'm/s'),
    finisherGrowth: num('Finisher growth', 9, 0, 30, 0.5, 'm/s'),
    spinRate: num('Spin speed', 1.8, 0.5, 4, 0.1, 'rev/s'),
    spinDamage: num('Damage per spin', 5, 0, 30, 0.5, '%'),
    spinLaunch: num('Spin knockback', 2, 0, 15, 0.1, 'm/s'),
    ascendAura: num('Aura', 1, 0, 3, 0.05, '×', { hint: 'Looks only' }),
  },
});

export type AscendTuning = SectionValues<typeof ascendSection>;
