// The Holy Slam's hit (docs/characters/j-christ.md §9.6): damage and reach grow with the air charge,
// and again with the orbs. Everyone in reach is launched at 70 degrees, away from the point.
import { Vector3 } from 'three';
import { areAllies } from '../../../combat/CombatWorld';
import { chestOf } from '../../../combat/hitTests';
import type { Combatant, HitSpec } from '../../../combat/types';
import type { AbilityContext } from '../../types';
import type { SwordTuning } from './swordTuning';
import type { AscendTuning } from './tuning';

export const SLAM_IMPACT_ID = 'jchrist.swordSlamHit';
const _dir = new Vector3();
const _chest = new Vector3();
const struckSet = new Set<Combatant>();
const spec: HitSpec = { damage: 0, baseKnockback: 0, knockbackGrowth: 0, launchAngle: 70 };

/** Damage multiplier and radius multiplier for a slam. */
export function slamScale(t: SwordTuning, charge: number, orbs: boolean): { damage: number; radius: number } {
  const orb = orbs ? t.slamOrbBonus : 1;
  return { damage: (1 + t.slamChargeBonus * charge) * orb, radius: orb };
}

/**
 * The LMB slam's ground impact: bigger the farther he fell, and with the orbs. Returns who it hit,
 * so the slam line that follows does not hit them again.
 */
export function strikeImpact(
  ctx: AbilityContext, t: SwordTuning, a: AscendTuning, at: Vector3, drop: number, orbs: boolean,
): { struck: ReadonlySet<Combatant>; scale: number } {
  const height = Math.min(1, drop / Math.max(t.airSlamHeight, 1e-3));
  const scale = (1 + t.airSlamBonus * height) * (orbs ? t.slamOrbBonus : 1);
  struckSet.clear();
  spec.damage = t.slamImpactDamage * scale;
  spec.baseKnockback = a.finisherLaunch;
  spec.knockbackGrowth = a.finisherGrowth;
  const radius = t.slamImpactRadius * scale;
  ctx.combat.forEachInRadius(at, radius, ctx.self.id, (target: Combatant) => {
    if (areAllies(ctx.self, target)) return;
    struckSet.add(target);
    chestOf(target, _chest);
    _dir.subVectors(_chest, at).setY(0);
    if (_dir.lengthSq() < 1e-6) _dir.set(0, 0, -1);
    ctx.combat.dealHit(target, spec, _dir.normalize(), ctx.self.id, SLAM_IMPACT_ID, _chest);
  });
  ctx.events.emit('ability:used', {
    ability: SLAM_IMPACT_ID, variant: 'strikeImpact', x: at.x, y: at.y, z: at.z, radius,
    // How high he fell, for the show: 0 close to the ground, 1 from 20 m, more beyond that.
    charge: Math.min(1.6, drop / 20),
  });
  return { struck: struckSet, scale };
}

export function slamImpact(
  ctx: AbilityContext, t: SwordTuning, a: AscendTuning, at: Vector3, charge: number, orbs: boolean,
): void {
  const scale = slamScale(t, charge, orbs);
  const radius = t.slamRadius * scale.radius;
  spec.damage = t.slamDamage * scale.damage;
  spec.baseKnockback = a.finisherLaunch;
  spec.knockbackGrowth = a.finisherGrowth;
  ctx.combat.forEachInRadius(at, radius, ctx.self.id, (target: Combatant) => {
    if (areAllies(ctx.self, target)) return;
    chestOf(target, _chest);
    _dir.subVectors(_chest, at).setY(0);
    if (_dir.lengthSq() < 1e-6) _dir.set(0, 0, -1);
    ctx.combat.dealHit(target, spec, _dir.normalize(), ctx.self.id, SLAM_IMPACT_ID, _chest);
  });
  ctx.events.emit('ability:used', {
    ability: SLAM_IMPACT_ID, variant: 'impact', x: at.x, y: at.y, z: at.z, radius,
    charge: Math.min(1, (scale.damage - 1) / 1.2 + 0.2),
  });
}
