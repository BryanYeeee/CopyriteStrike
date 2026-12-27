// Who F goes through, and who is near when he hits the world (§13).
import { Vector3 } from 'three';
import { createCombatHit } from '../../../combat/CombatWorld';
import type { Combatant, HitSpec } from '../../../combat/types';
import type { AbilityContext } from '../../types';
import { F_BODY } from '../duo/formation';
import { bodyPoint, reachTo } from '../combo/targeting';
import type { LaunchTuning } from './tuning';

/** His sword and elbows reach this much wider than he is (m). */
const WIDE = F_BODY.radius + 0.45;
const PIERCE_ANGLE = 35;
const IMPACT_ANGLE = 55;
/** Cracks need a floor at least this level. */
const LEVEL = 0.6;
const _at = new Vector3();
const _way = new Vector3();
const _from = new Vector3();

export class LaunchHits {
  private readonly hit: HitSpec = { damage: 0, baseKnockback: 0, knockbackGrowth: 0, launchAngle: 0, sparkColor: 0xffcb39 };
  private readonly found = createCombatHit();
  private readonly struck = new Set<string>();

  begin(): void { this.struck.clear(); }

  /** Everyone between `from` and `to`, once each. */
  pierce(ctx: AbilityContext, t: LaunchTuning, from: Vector3, to: Vector3, dir: Vector3): void {
    const { hit, struck } = this;
    const spares = this.spares;
    while (ctx.combat.sweep(from, to, WIDE, ctx.self.id, this.found, spares)) {
      const c = this.found.combatant!;
      struck.add(c.id);
      if (reachTo(ctx, c, from, 50) === Infinity) continue; // an ally, or behind a wall
      hit.damage = t.pierceDamage;
      hit.baseKnockback = t.pierceBase;
      hit.knockbackGrowth = t.pierceGrowth;
      hit.launchAngle = PIERCE_ANGLE;
      ctx.combat.dealHit(c, hit, dir, ctx.self.id, 'fnj.launch', bodyPoint(c, from.y, _at));
    }
  }

  private readonly spares = (c: Combatant): boolean => this.struck.has(c.id);

  /** `at`: on the surface; `normal`: out of it. */
  impact(ctx: AbilityContext, t: LaunchTuning, at: Vector3, normal: Vector3): void {
    const { hit } = this;
    const { x, y, z } = at;
    const floor = normal.y > LEVEL;
    _from.copy(at).addScaledVector(normal, 0.3);
    hit.damage = t.impactDamage;
    hit.baseKnockback = t.impactBase;
    hit.knockbackGrowth = t.impactGrowth;
    hit.launchAngle = IMPACT_ANGLE;
    for (const c of ctx.combat.all) {
      if (reachTo(ctx, c, _from, t.impactRadius) === Infinity) continue;
      _way.subVectors(c.position, _from).setY(0);
      if (_way.lengthSq() < 1e-6) _way.copy(normal);
      ctx.combat.dealHit(c, hit, _way, ctx.self.id, 'fnj.launch', bodyPoint(c, _from.y, _at));
    }
    ctx.events.emit('camera:shake', { damage: t.impactShake });
    ctx.events.emit('ability:used', { ability: 'fnj.launch', variant: 'impact', x, y, z, radius: t.impactRadius });
    if (floor) ctx.events.emit('ability:used', { ability: 'fnj.crack', x, y, z, radius: t.impactRadius });
  }
}
