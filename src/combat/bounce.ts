// The floor bounce (docs/combat.md §3): a 'bounce' launch meeting the ground.
import type { CombatTuning } from './tuning';

/** The upward speed after striking the floor falling at `fall`, or 0 if it just lands. */
export function bounceSpeed(fall: number, tuning: CombatTuning): number {
  if (fall <= 0 || fall < tuning.bounceMinSpeed) return 0;
  return Math.max(fall * tuning.bounceKeep, tuning.bounceMinUp);
}
