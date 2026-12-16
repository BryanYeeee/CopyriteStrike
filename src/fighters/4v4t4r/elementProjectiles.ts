import { Vector3 } from 'three';
import { blastDamage } from '../../combat/blast';
import { areAllies } from '../../combat/CombatWorld';
import type { ProjectileKind } from '../../combat/Projectiles';
import type { Combatant, HitSpec } from '../../combat/types';
import type { AbilityContext } from '../types';
import { visible } from './aiming';
import type { AttackTuning } from './tuning';

export type ElementShot = 'air' | 'water' | 'earth' | 'fire' | 'lightning' | 'metal' | 'chargedFire' | 'chargedLightning';
export const SHOT_SPEED: Record<ElementShot, number> = {
  air: 58, water: 45, earth: 35, fire: 49, lightning: 95, metal: 44, chargedFire: 40, chargedLightning: 85,
};

const tint: Record<ElementShot, number> = {
  air: 0xbceeff, water: 0x47afff, earth: 0x887056, fire: 0xff4929,
  lightning: 0xddedff, metal: 0xc2d4dc, chargedFire: 0xff5b24, chargedLightning: 0xb6c7ff,
};

export function applyBurn(ctx: AbilityContext, t: AttackTuning, target: Combatant): void {
  ctx.combat.applyEffect(target.id, ctx.self.id, {
    kind: 'burn', duration: t.burnDuration, magnitude: t.burnDamage, interval: t.burnInterval,
  });
}

export function elementProjectiles(
  ctx: AbilityContext, t: AttackTuning,
  impact: (point: Vector3, electric: boolean, radius: number) => void,
  splash: (point: Vector3) => void,
  windImpact: (point: Vector3, velocity: Vector3) => void,
): Record<ElementShot, ProjectileKind> {
  const spec: HitSpec = { damage: 0, baseKnockback: 7, knockbackGrowth: 9, launchAngle: 20 };
  const center = new Vector3();
  const direction = new Vector3();
  const spares = (target: Combatant) => areAllies(ctx.self, target);
  const build = (name: ElementShot): ProjectileKind => {
    const electric = name === 'lightning' || name === 'chargedLightning';
    const charged = name === 'chargedFire' || name === 'chargedLightning';
    const baseDamage = () => name === 'air' ? t.airDamage : name === 'water' ? t.waterDamage
      : name === 'earth' || name === 'metal' ? t.earthDamage : t.fireDamage;
    return {
      coverDamage: p => charged ? t.chargeDamageMin + (t.chargeDamageMax - t.chargeDamageMin) * p.power : baseDamage(),
      id: `4v4t4r.${name}`, radius: charged ? 0.48 : name === 'earth' || name === 'metal' ? 0.33 : 0.16,
      straightTime: 0.5, gravity: name === 'earth' || name === 'metal' ? 14 : 0,
      look: name === 'air' ? 'burst' : name === 'earth' || name === 'metal' ? 'rock'
        : electric ? 'bolt' : name === 'fire' || name === 'chargedFire' ? 'flame' : 'water',
      lifetime: name === 'metal' ? 1 : 2,
      hit: null, splat: false, tint: tint[name], spares,
      onImpact(p, point, normal, target) {
        if (name === 'water') splash(point);
        spec.baseKnockback = 7;
        spec.effect = electric ? 'electric' : undefined;
        if (charged) {
          const radius = t.chargeRadiusMin + (t.chargeRadiusMax - t.chargeRadiusMin) * p.power;
          const intensity = t.chargeDamageMin + (t.chargeDamageMax - t.chargeDamageMin) * p.power;
          center.copy(point);
          if (normal) center.addScaledVector(normal, 0.04);
          ctx.combat.forEachInRadius(center, radius, ctx.self.id, (victim, distance) => {
            if (spares(victim) || (victim !== target && !visible(ctx, center, victim, false))) return;
            spec.damage = blastDamage(distance, radius, intensity, 0.35);
            direction.copy(victim.position).sub(center);
            ctx.combat.dealHit(victim, spec, direction, ctx.self.id, this.id, center);
            if (!electric) applyBurn(ctx, t, victim);
          });
          impact(point, electric, radius);
          ctx.events.emit('combat:explosion', {
            x: point.x, y: point.y, z: point.z, radius, particlesOnly: true,
          });
          return;
        }
        if (name === 'air') windImpact(point, p.velocity);
        if (electric || name === 'fire') impact(point, electric, 0.94);
        if (!target) return;
        const burning = ctx.combat.effectsFor(target.id).burn > 0;
        if (name === 'water') {
          ctx.combat.applyEffect(target.id, ctx.self.id, { kind: 'slow', magnitude: t.waterSlow, duration: t.slowDuration });
          if (burning) return;
        }
        spec.damage = baseDamage() * (name === 'air' && burning ? t.airBurnBonus : 1);
        spec.baseKnockback = name === 'air' ? t.windKnockback : 7;
        ctx.combat.dealHit(target, spec, p.velocity, ctx.self.id, this.id, point);
        if (name === 'fire') applyBurn(ctx, t, target);
      },
    };
  };
  return {
    air: build('air'), fire: build('fire'), water: build('water'), earth: build('earth'),
    lightning: build('lightning'), metal: build('metal'), chargedFire: build('chargedFire'),
    chargedLightning: build('chargedLightning'),
  };
}
