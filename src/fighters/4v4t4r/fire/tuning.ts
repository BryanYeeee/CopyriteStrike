import { num, type SectionValues } from '../../../config/params';

export const fireSection = {
  id: 'fire', label: 'Fire element', scope: 'fighter', order: 38, collapsed: false,
  params: {
    hoverFuel: num('Hover fuel', 2.5, 0.2, 8, 0.1, 's'),
    hoverSpeed: num('Hover speed', 15, 3, 40, 0.5, 'm/s'),
    hoverAccel: num('Hover acceleration', 70, 10, 200, 1, 'm/s²'),
    hoverBrake: num('Hover braking without input', 20, 0, 100, 1, 'm/s²'),
    hoverCatch: num('Hover catch', 90, 10, 200, 1, 'm/s²'),
    hoverEntryVy: num('Hover entry rise speed', 0.5, 0, 5, 0.1, 'm/s'),
  },
} as const;
export type FireTuning = SectionValues<typeof fireSection>;
