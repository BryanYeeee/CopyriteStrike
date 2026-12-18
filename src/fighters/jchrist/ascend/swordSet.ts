// The sword's movement profile (docs/characters/j-christ.md §9.3): higher, hangier jumps that leave
// time for the overhead charge. The fighter's live sections with three keys read from the sword
// values. Built once; nothing is copied.
import type { MovementTuningSet } from '../../../movement/tuning';
import { overlayTuning } from '../../../movement/tuningOverlay';
import type { SwordTuning } from './swordTuning';

export function createSwordSet(base: MovementTuningSet, t: SwordTuning): MovementTuningSet {
  return overlayTuning(base, {
    air: {
      jumpVelocity: () => t.swordJumpVelocity,
      airJumpVelocity: () => t.swordAirJumpVelocity,
      gravity: () => t.swordGravity,
    },
  });
}
