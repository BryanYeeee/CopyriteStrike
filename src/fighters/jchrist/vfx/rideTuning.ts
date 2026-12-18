import { defineSection, int, num, type SectionValues } from '../../../config/params';

export const cloudRideSection = defineSection({
  id: 'cloudRide', label: 'Nimbus ride', scope: 'fighter', order: 71, collapsed: true,
  params: {
    rideMinSpeed: num('Ride from', 1, 0, 8, 0.1, 'm/s'),
    rideHeight: num('Lift', 0.35, 0, 1, 0.01, 'm'),
    rideBlend: num('Blend', 0.15, 0.02, 0.6, 0.01, 's'),
    rideBob: num('Bob', 0.04, 0, 0.2, 0.005, 'm'),
    rideBobRate: num('Bob rate', 1.5, 0.2, 6, 0.1, 'Hz'),
    rideTail: num('Tail length', 1.2, 0, 3, 0.05, 'm'),
    haloSize: num('Halo size', 0.2, 0.05, 0.6, 0.01, 'm'),
    haloHeight: num('Halo height', 0.28, 0, 0.8, 0.01, 'm'),
    haloGlow: num('Halo glow', 1, 0, 3, 0.05, '×'),
  },
});

export const wingsSection = defineSection({
  id: 'wings', label: 'Wings', scope: 'fighter', order: 72, collapsed: true,
  params: {
    wingSpan: num('Span', 2.6, 1, 4, 0.05, 'm'),
    wingTime: num('Duration', 0.55, 0.2, 1.5, 0.01, 's'),
    wingFlaps: int('Flaps', 2, 1, 4),
    wingFold: num('Fade', 0.25, 0.05, 0.8, 0.01, 's'),
    wingFeathers: int('Loose feathers', 8, 0, 16),
  },
});

export type CloudRideTuning = SectionValues<typeof cloudRideSection>;
export type WingsTuning = SectionValues<typeof wingsSection>;
