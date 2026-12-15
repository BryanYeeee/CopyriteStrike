// A hit without any ability, for testing knockback from the panel (docs/combat.md §8).
import { Vector3 } from 'three';
import type { CombatWorld } from './CombatWorld';
import type { CombatTuning } from './tuning';
import type { Combatant, HitSpec } from './types';

const spec: HitSpec = { damage: 0, baseKnockback: 0, knockbackGrowth: 0, launchAngle: 0 };
const _dir = new Vector3();
const _at = new Vector3();

/** Hits `target` away from `from`. */
export function testHit(
  combat: CombatWorld, target: Combatant, from: Vector3, tuning: CombatTuning,
): void {
  spec.damage = tuning.testDamage;
  spec.baseKnockback = tuning.testBaseKnockback;
  spec.knockbackGrowth = tuning.testKnockbackGrowth;
  spec.launchAngle = tuning.testLaunchAngle;
  _dir.copy(target.position).sub(from);
  _at.copy(target.position).y += target.height * 0.6;
  combat.dealHit(target, spec, _dir, 'debug', 'debug.hit', _at);
}
