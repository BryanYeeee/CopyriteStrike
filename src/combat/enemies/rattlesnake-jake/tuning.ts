// Rattlesnake Jake (docs/rattlesnake-jake.md).
import { defineSection, num, type SectionValues } from '../../../config/params';

const RAGE = 'Once every belt is broken';

export const rattlesnakeJakeSection = defineSection({
  id: 'jake', label: 'Rattlesnake Jake (-)', scope: 'common', order: 28, collapsed: true,
  params: {
    girth: num('Thickness', 1, 0.4, 1.3, 0.05, '×', { hint: '1 is a body 3 M-Men in radius and a head of 4' }),
    speed: num('Slither speed', 25, 5, 50, 0.5, 'm/s'),
    zigzag: num('Slither bend', 46, 0, 65, 1, 'deg', { hint: 'How far each S swings off his course' }),
    ripple: num('Body ripple', 2.2, 0, 3, 0.1, 'm', { hint: 'The wave that keeps running down him' }),
    beltHealth: num('Belt health', 45, 1, 400, 5, '%'),
    headHealth: num('Head health', 300, 10, 900, 10, '%'),
    gunHealth: num('Tail gun health', 90, 1, 600, 5, '%', { hint: 'Can be broken once the belts are' }),
    rushEvery: num('Time between rushes', 7, 1, 40, 0.5, 's'),
    warnTime: num('Rush warning', 1.1, 0.3, 4, 0.05, 's'),
    rushSpeed: num('Rush speed', 62, 20, 110, 1, 'm/s'),
    rushCommit: num('Rush stops turning within', 50, 0, 120, 1, 'm'),
    biteDamage: num('Bite damage', 34, 0, 100, 1, '%'),
    biteKnockback: num('Bite knockback', 28, 0, 60, 1, 'm/s'),
    nudgeDamage: num('Head bump damage', 5, 0, 40, 1, '%'),
    fireEvery: num('Time between shots', 5.5, 0.5, 30, 0.25, 's'),
    aimTime: num('Shot warning', 1, 0.2, 4, 0.05, 's'),
    shellSpeed: num('Shell speed', 72, 20, 200, 1, 'm/s'),
    shellLead: num('Shot lead', 0.6, 0, 1, 0.05, '×', { hint: '1 aims at exactly where you are heading' }),
    shellDamage: num('Shell damage', 24, 0, 100, 1, '%'),
    shellKnockback: num('Shell knockback', 22, 0, 60, 1, 'm/s'),
    blastRadius: num('Shell blast radius', 8, 1, 25, 0.5, 'm'),
    staggerTime: num('Stunned when the aura breaks', 3.5, 0, 15, 0.25, 's'),
    crashTime: num('Dazed by hitting a column', 2.2, 0, 10, 0.25, 's'),
    rageSpeed: num('Enraged speed', 1.45, 1, 3, 0.05, '×', { hint: RAGE }),
    rageRush: num('Enraged time between rushes', 0.4, 0.05, 1, 0.05, '×', { hint: RAGE }),
    rageFire: num('Enraged time between shots', 0.36, 0.05, 1, 0.02, '×', { hint: RAGE }),
    rageShell: num('Enraged shell speed', 1.45, 1, 3, 0.05, '×', { hint: RAGE }),
  },
});

export type RattlesnakeJakeTuning = SectionValues<typeof rattlesnakeJakeSection>;
