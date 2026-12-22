import { defineSection, num, type SectionValues } from '../../../config/params';

export const accelSection = defineSection({
  id: 'accel', label: 'Accel & charged punch', scope: 'fighter', order: 57, collapsed: true,
  params: {
    accelDelay: num('Zoom before accel', 3, 0.5, 20, 0.1, 's'),
    accelTau: num('Speed-up time', 6, 1, 30, 0.5, 's'),
    accelMaxSpeed: num('Top speed', 70, 30, 120, 1, 'm/s'),
    chargeGain: num('Charge gain', 1, 0, 3, 0.05, '×'),
    chargeHalf: num('Charge time scale', 3, 0.5, 30, 0.5, 's'),
    bigDamage: num('Big punch damage', 10, 0, 40, 0.5, '%'),
    bigBase: num('Big base knockback', 18, 0, 60, 0.5, 'm/s'),
    bigGrowth: num('Big growth', 47.5, 0, 120, 0.5, 'm/s'),
    speedGain: num('Knockback from speed', 0.3, 0, 2, 0.05, '×'),
    swingWindup: num('Big windup', 0.8, 0.1, 1.5, 0.05, 's'),
    perfectLeeway: num('Perfect leeway', 0.07, 0.01, 0.3, 0.01, 's', { hint: 'Either side of the windup ending' }),
    swingBonus: num('Perfect knockback', 1.8, 1, 4, 0.05, '×'),
    accelCameraUp: num('Camera raise', 0.5, -1, 2, 0.05, 'm'),
    bigEndlag: num('Endlag', 0.6, 0, 1.5, 0.05, 's'),
    endlagMax: num('Most endlag', 1.4, 0, 3, 0.05, 's'),
    bigHitstop: num('Hitstop', 0.05, 0, 0.3, 0.005, 's'),
    hitstopMax: num('Most hitstop', 0.25, 0, 0.6, 0.005, 's'),
    driftPerSpeed: num('Drift per extra m/s', 0.012, 0, 0.05, 0.001, 's'),
    driftMax: num('Longest drift', 0.8, 0.1, 2, 0.05, 's'),
  },
});
export type AccelTuning = SectionValues<typeof accelSection>;
