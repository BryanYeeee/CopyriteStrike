import { defineSection, num, type SectionValues } from '../../../config/params';

export const blueSection = defineSection({
  id: 'blue', label: 'Blue Form (4 as J)', scope: 'fighter', order: 61, collapsed: true,
  params: {
    blueTime: num('Lasts', 14, 1, 120, 1, 's'),
    cooldown: num('Cooldown', 14, 0, 120, 1, 's', { hint: 'From being back beside F' }),
    flySpeed: num('Speed', 17, 2, 60, 0.5, 'm/s'),
    fastSpeed: num('Speed with Shift', 25, 2, 80, 0.5, 'm/s'),
    response: num('Response', 8, 0.5, 40, 0.5, '1/s'),
    flyHeight: num('Body height', 1.3, 0.8, 3, 0.05, 'm', { applies: 'next-action', hint: 'The capsule: his length is only drawn' }),
    returnSpeed: num('Streaks home at', 42, 5, 120, 1, 'm/s'),
  },
});
export type BlueTuning = SectionValues<typeof blueSection>;
