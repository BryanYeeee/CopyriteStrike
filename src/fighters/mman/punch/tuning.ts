import { defineSection, num, type SectionValues } from '../../../config/params';
import { STROKES } from './strokes';

export const punchSection = defineSection({
  id: 'punch', label: 'Punch', scope: 'fighter', order: 51, collapsed: true,
  params: {
    chainOverlap: num('Chain overlap', 0.05, 0, 0.12, 0.005, 's'),
    punchReach: num('Reach', 1.6, 0.5, 4, 0.1, 'm'),
    punchRadius: num('Hit radius', 0.9, 0.2, 2, 0.1, 'm'),
    lunge: num('Lunge', 8, 0, 20, 0.5, 'm/s'),
    lungeAssist: num('Lunge assist', 3.5, 0, 8, 0.1, 'm'),
    selfHitstop: num('Own hitstop', 0.05, 0, 0.2, 0.005, 's'),
    jabStun: num('Jab and cross stun', 0.2, 0, 0.6, 0.01, 's'),
    uppercutRise: num('Big uppercut rise', 0.6, 0, 2, 0.05, 'm'),
    airGravity: num('Air gravity', 0.2, 0, 1, 0.05, '×'),
    flightPunchSpeed: num('Flight punch speed', 12, 0, 30, 0.5, 'm/s'),
  },
});
export type PunchTuning = SectionValues<typeof punchSection>;

export const strokeSections = STROKES.map((s, i) => defineSection({
  id: `punchStroke${i + 1}`, label: `Punch ${i + 1}: ${s.label.toLowerCase()}`,
  scope: 'fighter', order: 52, collapsed: true,
  params: {
    windup: num('Windup', s.windup, 0.02, 0.4, 0.005, 's'),
    strike: num('Strike', s.strike, 0.02, 0.2, 0.005, 's'),
    recovery: num('Recovery', s.recovery, 0.05, 0.5, 0.005, 's'),
    damage: num('Damage', s.damage, 0, 30, 0.5, '%'),
    base: num('Base knockback', s.base, 0, 60, 0.5, 'm/s'),
    growth: num('Knockback growth', s.growth, 0, 80, 0.5, 'm/s'),
    angle: num('Launch angle', s.angle, -90, 90, 1, '°'),
  },
}));
export type StrokeTuning = SectionValues<(typeof strokeSections)[number]>;
