import { defineSection, num, type SectionValues } from '../../../config/params';

export const musicSection = defineSection({
  id: 'music', label: 'Music Man', scope: 'fighter', order: 62, collapsed: true,
  params: {
    bpm: num('Beat', 132, 60, 220, 1, 'bpm'),
    pulse: num('Stun every', 0.45, 0.1, 2, 0.01, 's'),
    damage: num('Damage a pulse', 1, 0, 10, 0.5, '%'),
    stun: num('Stun', 0.7, 0.1, 3, 0.05, 's'),
    groundRadius: num('Radius on the ground', 9, 2, 25, 0.5, 'm'),
    airRadius: num('Radius in the air', 5.5, 1, 25, 0.5, 'm'),
    groundSpeed: num('Ground speed', 2.8, 0, 10, 0.1, 'm/s'),
    airSpeed: num('Flight speed', 3.4, 0, 20, 0.1, 'm/s'),
    maxTime: num('Longest set', 6, 1, 20, 0.5, 's'),
    cooldown: num('Cooldown', 5, 0, 20, 0.5, 's'),
    notesPerBeat: num('Notes a beat', 12, 0, 32, 1, ''),
  },
});
export type MusicTuning = SectionValues<typeof musicSection>;
