import { defineSection, num, type SectionValues } from '../../../config/params';

export const hopSection = defineSection({
  id: 'hop', label: 'Bunny hop', scope: 'fighter', order: 50, collapsed: false,
  params: {
    hopRate: num('Hop rate', 3.2, 1, 8, 0.1, 'Hz'),
    hopHeight: num('Hop height', 0.45, 0, 1.5, 0.01, 'm', { hint: 'Looks only' }),
    hopTurnGrip: num('Hop turn grip', 85, 10, 300, 1, 'm/s²', { hint: 'Turn rate = grip / speed' }),
    hopFriction: num('Hop friction', 0.6, 0, 10, 0.1, '1/s', { hint: 'Bleed above the sprint cap' }),
  },
});

export type HopTuning = SectionValues<typeof hopSection>;
