import { num, type SectionValues } from '../../../config/params';

export const airSection = {
  id: 'airKit', label: 'Air element', scope: 'fighter', order: 37, collapsed: false,
  params: {
    glideSpeed: num('Glide travelling speed', 18, 4, 40, 0.5, 'm/s'),
    glideFallSpeed: num('Glide descent speed', 3, 1, 10, 0.25, 'm/s'),
    diveSpeed: num('Glider dive speed limit', 42, 10, 80, 1, 'm/s'),
  },
} as const;
export type AirTuning = SectionValues<typeof airSection>;
