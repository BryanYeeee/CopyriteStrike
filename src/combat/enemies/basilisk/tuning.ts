// The Basilisk (docs/basilisk.md).
import { defineSection, num, type SectionValues } from '../../../config/params';

export const basiliskSection = defineSection({
  id: 'basilisk', label: 'Basilisk (-)', scope: 'common', order: 28, collapsed: true,
  params: {
    girth: num('Thickness', 1, 0.4, 1.3, 0.05, '×', { hint: '1 is a body 3 M-Men in radius and a head of 4' }),
    speed: num('Slither speed', 16, 2, 40, 0.5, 'm/s'),
    zigzag: num('Zigzag', 38, 0, 60, 1, 'deg', { hint: 'How far it swings off its course, at most' }),
    ringHealth: num('Ring health', 45, 1, 400, 5, '%'),
    headHealth: num('Head health', 300, 10, 900, 10, '%'),
    rushEvery: num('Time between rushes', 7, 1, 40, 0.5, 's'),
    warnTime: num('Rush warning', 1.2, 0.3, 4, 0.05, 's'),
    rushSpeed: num('Rush speed', 58, 20, 100, 1, 'm/s'),
    rushCommit: num('Rush stops turning within', 50, 0, 120, 1, 'm'),
    biteDamage: num('Bite damage', 34, 0, 100, 1, '%'),
    biteKnockback: num('Bite knockback', 28, 0, 60, 1, 'm/s'),
    nudgeDamage: num('Head bump damage', 5, 0, 40, 1, '%'),
    tailDamage: num('Tail blade damage', 20, 0, 100, 1, '%'),
    tailKnockback: num('Tail blade knockback', 22, 0, 60, 1, 'm/s'),
    tailTime: num('Tail swing time', 2.6, 0.8, 8, 0.1, 's', { hint: 'There and back' }),
    tailSwing: num('Tail swing', 66, 0, 85, 1, 'deg', { hint: 'To each side' }),
    staggerTime: num('Stunned when the aura breaks', 5, 0, 15, 0.25, 's'),
    crashTime: num('Stunned by hitting a column', 2.5, 0, 10, 0.25, 's'),
  },
});

export type BasiliskTuning = SectionValues<typeof basiliskSection>;
