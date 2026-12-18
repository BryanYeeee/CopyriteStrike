import { bool, defineSection, num, type SectionValues } from '../params';

export const cameraSection = defineSection({
  id: 'camera',
  label: 'Camera',
  scope: 'common',
  order: 10,
  collapsed: false,
  params: {
    sensitivity: num('Mouse sensitivity', 0.12, 0.02, 0.5, 0.01, 'deg/px'),
    invertY: bool('Invert Y', false),
    lookSmoothing: num('Look smoothing', 0, 0, 0.9, 0.05, undefined, { hint: '0 = raw mouse' }),
    pitchMin: num('Pitch min', -55, -89, 0, 1, 'deg'),
    pitchMax: num('Pitch max', 70, 0, 89, 1, 'deg'),
    distance: num('Distance', 5.5, 2, 12, 0.1, 'm'),
    pivotHeight: num('Pivot height', 2.4, 0.5, 3, 0.05, 'm'),
    lowPivotHeight: num('Low pivot height', 1.6, 0.3, 2, 0.05, 'm'),
    shoulderOffset: num('Shoulder offset', 0.9, -1.5, 1.5, 0.05, 'm'),
    selectTime: num('Fighter select swing', 0.28, 0, 0.6, 0.01, 's'),
    followSharpnessH: num('Follow sharpness H', 22, 1, 60, 1, '1/s'),
    followSharpnessV: num('Follow sharpness V', 10, 1, 60, 1, '1/s'),
    maxLag: num('Max follow lag', 2, 0, 6, 0.1, 'm'),
    speedDistanceGain: num('Speed distance gain', 0.06, 0, 0.3, 0.005, 'm per m/s'),
    maxExtraDistance: num('Max extra distance', 2.5, 0, 8, 0.1, 'm'),
    fovBase: num('FOV', 72, 50, 100, 1, 'deg'),
    fovMax: num('FOV max', 92, 60, 120, 1, 'deg'),
    fovSpeedGain: num('FOV speed gain', 0.5, 0, 2, 0.05, 'deg per m/s'),
    fovSharpness: num('FOV sharpness', 6, 1, 30, 0.5, '1/s'),
    collisionRadius: num('Collision radius', 0.25, 0.05, 0.6, 0.01, 'm'),
    collisionPadding: num('Collision padding', 0.1, 0, 0.5, 0.01, 'm'),
    collisionRecoverSharpness: num('Collision recovery', 5, 0.5, 30, 0.5, '1/s'),
    landingDip: num('Landing dip', 0.012, 0, 0.05, 0.001, 'm per m/s'),
    hitShakePerDamage: num('Hit shake', 0.02, 0, 0.1, 0.005, 'm per %'),
    hitShakeMax: num('Hit shake max', 0.35, 0, 1, 0.01, 'm'),
    hitShakeTime: num('Hit shake time', 0.2, 0.05, 1, 0.01, 's'),
  },
});

export type CameraTuning = SectionValues<typeof cameraSection>;
