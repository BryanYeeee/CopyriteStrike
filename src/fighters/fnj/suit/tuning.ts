import { defineSection, num, type SectionValues } from '../../../config/params';

/** The model is drawn this tall; the capsule follows `height`. */
export const SUIT_HEIGHT = 2.9;

export const suitSection = defineSection({
  id: 'suit', label: 'The Suit (4)', scope: 'fighter', order: 59, collapsed: true,
  params: {
    suitTime: num('Lasts', 20, 2, 120, 1, 's'),
    cooldown: num('Cooldown', 12, 0, 120, 1, 's', { hint: 'From the pop' }),
    enterTime: num('Transformation', 1.7, 0.5, 4, 0.05, 's', { applies: 'next-action' }),
    height: num('Height', SUIT_HEIGHT, 2, 6, 0.1, 'm', { applies: 'next-action' }),
    radius: num('Radius', 0.75, 0.3, 2, 0.05, 'm', { applies: 'next-action' }),
    runSpeed: num('Run speed', 10, 2, 40, 0.5, 'm/s'),
    sprintSpeed: num('Sprint speed', 23, 2, 60, 0.5, 'm/s'),
    accel: num('Acceleration', 75, 5, 200, 1, 'm/s²'),
    turnGrip: num('Turn grip', 70, 10, 300, 1, 'm/s²'),
    gravity: num('Gravity', 40, 5, 120, 1, 'm/s²'),
    jumpVelocity: num('Jump velocity', 17, 3, 40, 0.5, 'm/s'),
    stepLength: num('Step length', 2, 0.5, 6, 0.1, 'm'),
    sprintStep: num('Sprint step length', 3.4, 0.5, 8, 0.1, 'm'),
    stepShake: num('Footfall shake', 0.13, 0, 1, 0.01, '% per m/s', { hint: 'As a hit of this damage would' }),
    cameraScale: num('Camera pull-back', 1.35, 1, 3, 0.05, '×'),
  },
});
export type SuitTuning = SectionValues<typeof suitSection>;
