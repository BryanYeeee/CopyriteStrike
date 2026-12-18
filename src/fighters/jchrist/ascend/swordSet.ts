// The sword's movement profile (docs/characters/j-christ.md §9.3): higher, hangier jumps that leave
// time for the overhead charge. The fighter's live sections with three keys read from the sword
// values. Built once; nothing is copied.
import type { MovementTuningSet } from '../../../movement/tuning';
import { overlayTuning } from '../../../movement/tuningOverlay';
import type { SwordTuning } from './swordTuning';

/** The sword's profile while LMB is held: the same jumps, but a slow, heavy trudge on the ground. */
export function createHeldSet(sword: MovementTuningSet, base: MovementTuningSet, t: SwordTuning): MovementTuningSet {
  return overlayTuning(sword, {
    ground: {
      runSpeed: () => base.ground.runSpeed * t.chopMoveScale,
      sprintSpeed: () => base.ground.sprintSpeed * t.chopMoveScale,
      groundAccel: () => base.ground.groundAccel * 0.6,
      sprintAccel: () => base.ground.sprintAccel * 0.6,
    },
  });
}

export function createSwordSet(base: MovementTuningSet, t: SwordTuning): MovementTuningSet {
  return overlayTuning(base, {
    air: {
      jumpVelocity: () => t.swordJumpVelocity,
      airJumpVelocity: () => t.swordAirJumpVelocity,
      gravity: () => t.swordGravity,
    },
  });
}
