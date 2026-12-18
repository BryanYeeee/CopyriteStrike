// The Pound's hit (docs/characters/j-christ.md §9.8): damage within `poundRadius`, launched at 75 degrees.
// Orbs multiply the damage and the radius by `slamOrbBonus`. Returns who it hit, so the halo ring
// does not hit them again.
import { Vector3 } from 'three';
import { areAllies } from '../../../combat/CombatWorld';
import { chestOf } from '../../../combat/hitTests';
import type { Combatant, HitSpec } from '../../../combat/types';
import type { AbilityContext } from '../../types';
import type { SwordTuning } from './swordTuning';
import type { AscendTuning } from './tuning';

export const POUND_ID = 'jchrist.swordPoundHit';
const _dir = new Vector3();
const _chest = new Vector3();
const spec: HitSpec = { damage: 0, baseKnockback: 0, knockbackGrowth: 0, launchAngle: 75 };
const struck = new Set<Combatant>();

export function poundImpact(
  ctx: AbilityContext, t: SwordTuning, a: AscendTuning, at: Vector3, orbs: boolean,
): ReadonlySet<Combatant> {
  const bonus = orbs ? t.slamOrbBonus : 1;
  struck.clear();
  spec.damage = t.poundDamage * bonus;
  spec.baseKnockback = a.finisherLaunch;
  spec.knockbackGrowth = a.finisherGrowth;
  ctx.combat.forEachInRadius(at, t.poundRadius * bonus, ctx.self.id, (target) => {
    if (areAllies(ctx.self, target)) return;
    struck.add(target);
    chestOf(target, _chest);
    _dir.subVectors(_chest, at).setY(0);
    if (_dir.lengthSq() < 1e-6) _dir.set(0, 0, -1);
    ctx.combat.dealHit(target, spec, _dir.normalize(), ctx.self.id, POUND_ID, _chest);
  });
  ctx.events.emit('ability:used', {
    ability: POUND_ID, variant: 'impact', x: at.x, y: at.y, z: at.z,
    radius: t.poundRingRadius * bonus, charge: orbs ? 0.8 : 0.15,
  });
  return struck;
}
