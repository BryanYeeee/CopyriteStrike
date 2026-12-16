import { defineSection, int, num, type SectionValues } from '../../../config/params';

export const oinkSection = defineSection({
  id: 'oink', label: 'Big Oink (RMB)', scope: 'fighter', order: 54, collapsed: true,
  params: {
    oinkStartup: num('Startup', 0, 0, 0.2, 0.01, 's'),
    oinkBuffer: num('Input buffer', 0.1, 0, 0.3, 0.01, 's'),
    oinkRange: num('Range', 14, 2, 40, 0.5, 'm'),
    oinkHalfAngle: num('Cone half-angle', 35, 5, 90, 1, 'deg'),
    oinkDamage: num('Damage', 2, 0, 30, 0.5, '%'),
    oinkKnockback: num('Knockback', 22, 0, 50, 0.5, 'm/s'),
    oinkKnockbackGrowth: num('Knockback growth', 0.6, 0, 3, 0.05, 'm/s per %'),
    oinkEdge: num('Edge strength', 0.5, 0, 1, 0.05, '×', { hint: 'Knockback share at the range' }),
    oinkMinAngle: num('Min launch angle', 10, 0, 60, 1, 'deg'),
    oinkRecoil: num('Recoil', 38, 0, 80, 0.5, 'm/s'),
    oinkVerticalScale: num('Vertical recoil', 1.1, 0, 3, 0.05, '×'),
    oinkGroundLift: num('Ground lift', 8, 0, 15, 0.5, 'm/s'),
    oinkAirDecay: num('Air decay', 0.75, 0, 1, 0.01, '× per oink', { hint: 'Each oink in one airtime' }),
    oinkPitchGain: num('Pitch gain', 1.5, 1, 2, 0.05, '×', { hint: 'Looking down reaches straight down' }),
    oinkCharges: int('Charges', 3, 1, 6),
    oinkChargeTime: num('Charge time', 1.1, 0.2, 5, 0.05, 's', { hint: 'One charge at a time' }),
    oinkRecovery: num('Recovery', 0.22, 0, 1, 0.01, 's'),
    oinkWaveScale: num('Wave size', 1, 0.2, 3, 0.05, '×', { hint: 'Looks only' }),
  },
});

export type OinkTuning = SectionValues<typeof oinkSection>;
