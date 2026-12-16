import { defineSection, int, num, type SectionValues } from '../../../config/params';

export const dinoSection = defineSection({
  id: 'dino', label: 'Dinosaur Mode (4)', scope: 'fighter', order: 58, collapsed: true,
  params: {
    dinoDuration: num('Duration', 40, 5, 120, 1, 's', { hint: 'Provisional' }),
    dinoCooldown: num('Cooldown', 30, 0, 120, 1, 's', { hint: 'Provisional; from the end of the shrink' }),
    runZoom: num('Run camera pull-back', 0.5, 0, 2, 0.05, '×', { hint: 'Extra pull-back at sprint speed, either form' }),
    dinoEatTime: num('Eat time', 0.9, 0.3, 2, 0.05, 's'),
    dinoGrowTime: num('Grow time', 0.5, 0.1, 2, 0.05, 's'),
    dinoShrinkTime: num('Shrink time', 0.45, 0.1, 2, 0.05, 's'),
    dinoExitGrace: num('Exit grace', 1.5, 0, 4, 0.1, 's', { hint: 'How long an ending waits for an attack or the air' }),
    dinoScale: num('Size', 10, 1.5, 15, 0.5, '×', { applies: 'next-action' }),
    dinoCameraScale: num('Camera pull-back', 7, 1, 12, 0.1, '×'),
    dinoRunSpeed: num('Run speed', 25, 2, 60, 0.5, 'm/s'),
    dinoSprintSpeed: num('Sprint speed', 40, 2, 80, 0.5, 'm/s'),
    dinoAccel: num('Acceleration', 60, 5, 200, 1, 'm/s²'),
    dinoTurnGrip: num('Turn grip', 80, 10, 300, 1, 'm/s²'),
    dinoTurnRate: num('Facing turn rate', 360, 90, 2000, 10, '°/s'),
    dinoGravity: num('Gravity', 70, 5, 150, 1, 'm/s²'),
    dinoJumpVelocity: num('Jump velocity', 14, 3, 40, 0.1, 'm/s'),
    dinoAirJumps: int('Air jumps', 0, 0, 2, undefined, { hint: 'Provisional' }),
    dinoAirControl: num('Air control', 0.4, 0, 1, 0.05),
    dinoSlideFriction: num('Slide friction', 8, 0, 40, 0.5, 'm/s²'),
    dinoRollSpeed: num('Roll speed', 40, 3, 100, 0.5, 'm/s'),
    dinoCryScale: num('Cry scale', 3.5, 1, 8, 0.1, '×'),
    dinoDashSpeedScale: num('Dash speed scale', 1.25, 1, 2, 0.05, '×'),
    dinoDashTimeScale: num('Dash time scale', 1.3, 1, 2, 0.05, '×'),
    dinoDashDamageScale: num('Dash damage scale', 1.6, 1, 3, 0.05, '×'),
    dinoMeteorSizeScale: num('Meteor size scale', 3, 1, 8, 0.1, '×'),
    dinoMeteorDamageScale: num('Meteor damage scale', 1.5, 1, 3, 0.05, '×'),
  },
});

export type DinoTuning = SectionValues<typeof dinoSection>;
