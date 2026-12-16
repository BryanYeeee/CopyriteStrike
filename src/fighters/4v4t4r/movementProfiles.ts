import type { MovementTuningSet } from '../../movement/tuning';
import { overlayTuning } from '../../movement/tuningOverlay';
import type { ElementMovementTuning } from './tuning';

/** The cycle order: 1 steps forward, Ctrl+1 back. */
export const ELEMENTS = ['air', 'water', 'earth', 'fire'] as const;
export type Element = typeof ELEMENTS[number];

/** `castSpeed` is the live slow-down while a move is being cast; it touches run and sprint only. */
export function createElementProfiles(
  base: MovementTuningSet, t: ElementMovementTuning, castSpeed: () => number,
  /** 1 on solid ground, less while she stands on ice. */
  grip: () => number,
  /** What a stance does to the air, as multipliers. */
  stance: { gravity: () => number; fall: () => number; control: () => number },
) {
  const speeds = (run: () => number, sprint: () => number) => ({
    runSpeed: () => base.ground.runSpeed * run() * castSpeed(),
    sprintSpeed: () => base.ground.sprintSpeed * sprint() * castSpeed(),
  });
  const one = () => 1;
  const airJump = () => base.air.jumpVelocity * t.airJump;
  const fireJump = () => base.air.jumpVelocity * t.fireJump;
  const air = overlayTuning(base, {
    ground: {
      ...speeds(() => t.airRun, () => t.airScooter),
      groundAccel: () => base.ground.groundAccel * t.airAgility,
      sprintAccel: () => base.ground.sprintAccel * t.airAgility,
      groundTurnGrip: () => base.ground.groundTurnGrip * t.airAgility,
    },
    air: { jumpVelocity: airJump, airAccel: () => base.air.airAccel * t.airAgility },
    slide: { slideJumpVelocity: airJump },
    holdAirJumps: true, // the jetpack is Air's second jump
  });
  const water = overlayTuning(base, {
    ground: speeds(one, one),
    slide: {
      slideEntryBoost: () => base.slide.slideEntryBoost * t.waterSlideBoost,
      slideBoostMaxSpeed: () => base.slide.slideBoostMaxSpeed * t.waterSlideBoost,
      slideFriction: () => base.slide.slideFriction * t.waterSlideFriction,
    },
  });
  const earth = overlayTuning(base, { ground: speeds(() => t.earthRun, () => t.earthRun) });
  const fire = overlayTuning(base, {
    ground: {
      ...speeds(one, () => t.fireSprint),
      sprintAccel: () => base.ground.sprintAccel * t.fireAccel,
    },
    air: {
      jumpVelocity: fireJump,
      airJumpVelocity: () => base.air.airJumpVelocity * t.fireAirJump,
    },
    slide: { slideJumpVelocity: fireJump },
  });
  const onIce = (set: MovementTuningSet) => overlayTuning(set, {
    ground: {
      groundDecel: () => set.ground.groundDecel * grip(),
      groundFriction: () => set.ground.groundFriction * grip(),
    },
    slide: { slideFriction: () => set.slide.slideFriction * grip() },
    air: {
      gravity: () => set.air.gravity * stance.gravity(),
      maxFallSpeed: () => set.air.maxFallSpeed * stance.fall(),
      airAccel: () => set.air.airAccel * stance.control(),
    },
    holdAirJumps: set.holdAirJumps,
  });
  return { air: onIce(air), water: onIce(water), earth: onIce(earth), fire: onIce(fire) };
}
