import type { MovementTuningSet } from '../../movement/tuning';
import { overlayTuning } from '../../movement/tuningOverlay';
import type { ElementMovementTuning } from './tuning';

export const ELEMENTS = ['air', 'fire', 'water', 'earth'] as const;
export type Element = typeof ELEMENTS[number];

export function createElementProfiles(base: MovementTuningSet, t: ElementMovementTuning) {
  const airJump = () => base.air.jumpVelocity * t.airJump;
  const fireJump = () => airJump() * t.fireJump;
  const air = overlayTuning(base, {
    ground: {
      runSpeed: () => base.ground.runSpeed * t.airRun,
      sprintSpeed: () => base.ground.sprintSpeed * t.airRun,
      groundAccel: () => base.ground.groundAccel * t.airAgility,
      sprintAccel: () => base.ground.sprintAccel * t.airAgility,
      groundTurnGrip: () => base.ground.groundTurnGrip * t.airAgility,
    },
    air: { jumpVelocity: airJump, airAccel: () => base.air.airAccel * t.airAgility },
    slide: { slideJumpVelocity: airJump },
  });
  const fire = overlayTuning(base, {
    ground: {
      sprintSpeed: () => base.ground.sprintSpeed * t.fireSprint,
      sprintAccel: () => base.ground.sprintAccel * t.fireAccel,
    },
    air: { jumpVelocity: fireJump, groundJumpRiseGravity: () => t.fireJump ** 2 },
    slide: { slideJumpVelocity: fireJump },
  });
  const water = overlayTuning(base, {
    slide: {
      slideEntryBoost: () => base.slide.slideEntryBoost * t.waterSlideBoost,
      slideBoostMaxSpeed: () => base.slide.slideBoostMaxSpeed * t.waterSlideBoost,
      slideFriction: () => base.slide.slideFriction * t.waterSlideFriction,
    },
  });
  const earth = overlayTuning(base, {
    ground: {
      runSpeed: () => base.ground.runSpeed * t.earthRun,
      sprintSpeed: () => base.ground.sprintSpeed * t.earthRun,
    },
  });
  return { air, fire, water, earth };
}
