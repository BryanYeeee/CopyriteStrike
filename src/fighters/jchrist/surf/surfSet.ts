// The surf movement profile (docs/characters/j-christ.md §10): the live base sections, with some keys
// read from the surf values. Built once; nothing is copied.
import type { MovementTuningSet } from '../../../movement/tuning';
import { overlayTuning } from '../../../movement/tuningOverlay';
import type { SurfTuning } from './tuning';

export function createSurfSet(base: MovementTuningSet, t: SurfTuning): MovementTuningSet {
  return overlayTuning(base, {
    ground: {
      runSpeed: () => t.surfRunSpeed,
      sprintSpeed: () => t.surfSprintSpeed,
      groundAccel: () => t.surfAccel,
      sprintAccel: () => t.surfAccel,
      groundTurnGrip: () => t.surfTurnGrip,
      groundFriction: () => t.surfGroundFriction,
    },
    air: {
      gravity: () => t.surfGravity,
      jumpVelocity: () => t.surfKickflipVelocity,
      airJumpVelocity: () => t.surfOllieVelocity,
      maxAirJumps: () => (t.surfEndlessJumps ? Infinity : t.surfAirJumps),
      airAccel: () => t.surfAirAccel,
      airControl: () => t.surfAirControl,
      airFriction: () => t.surfAirFriction,
    },
    slide: { slideFriction: () => t.surfSlideFriction },
  });
}
