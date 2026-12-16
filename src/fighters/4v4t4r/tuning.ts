import { num, type SectionValues } from '../../config/params';

export const elementMovementSection = {
  id: 'elementMovement', label: 'Element movement', scope: 'fighter', order: 36, collapsed: false,
  params: {
    camera: num('Camera pull-back for her size', 1.35, 1, 2, 0.05, '×'),
    hold: num('Tap or hold threshold', 0.18, 0.05, 0.6, 0.01, 's'),
    airRun: num('Air run', 1.15, 0.5, 2, 0.01, '×'),
    airScooter: num('Air scooter sprint', 1.5, 1, 3, 0.05, '×'),
    airAgility: num('Air acceleration and grip', 1.3, 0.5, 3, 0.05, '×'),
    airJump: num('Air ground jump', 1.25, 1, 2, 0.05, '×'),
    waterSlideBoost: num('Water slide boost and cap', 1.25, 1, 2, 0.05, '×'),
    waterSlideFriction: num('Water slide friction', 0.75, 0.1, 1, 0.05, '×'),
    earthRun: num('Earth run and sprint', 0.85, 0.4, 1, 0.05, '×'),
    fireSprint: num('Fire sprint', 1.4, 1, 3, 0.05, '×'),
    fireAccel: num('Fire sprint acceleration', 1.7, 1, 3, 0.05, '×'),
    fireJump: num('Fire ground jump', 0.85, 0.5, 1.5, 0.05, '×'),
    fireAirJump: num('Fire air jump', 1.15, 0.5, 2, 0.05, '×'),
  },
} as const;
export type ElementMovementTuning = SectionValues<typeof elementMovementSection>;
