// The Pound's halo ring (docs/characters/j-christ.md §9.8): a flat ring racing out along the ground to
// `poundRingRadius`, hitting each target it reaches once and pushing it outward. Deliberately short:
// the slam line reaches farther in a straight line. A fighter-local sim entity.
import { Vector3 } from 'three';
import { areAllies } from '../../../combat/CombatWorld';
import type { Combatant, HitSpec } from '../../../combat/types';
import type { AbilityContext } from '../../types';
import type { SwordTuning } from './swordTuning';

export const HALO_ID = 'jchrist.swordHalo';
/** How long the ring takes to reach its full radius (s). */
export const HALO_TIME = 0.35;
const _centre = new Vector3();
const _push = new Vector3();
const _chest = new Vector3();

export class HaloRing {
  active = false;
  radius = 0;
  private reach = 0;
  private readonly origin = new Vector3();
  private readonly struck = new Set<Combatant>();
  private readonly spec: HitSpec = { damage: 0, baseKnockback: 6, knockbackGrowth: 3, launchAngle: 30 };

  constructor(private readonly ctx: AbilityContext, private readonly t: SwordTuning) {}

  start(at: Vector3, reach: number, already: ReadonlySet<Combatant>): void {
    this.active = true;
    this.radius = 0;
    this.reach = reach;
    this.origin.copy(at);
    this.struck.clear();
    already.forEach((c) => this.struck.add(c));
  }

  reset(): void {
    this.active = false;
    this.struck.clear();
  }

  tick(dt: number): void {
    if (!this.active) return;
    this.radius = Math.min(this.reach, this.radius + (this.reach / HALO_TIME) * dt);
    _centre.copy(this.origin).setY(this.origin.y + 0.9);
    this.ctx.combat.forEachInRadius(_centre, this.radius, this.ctx.self.id, this.contact);
    if (this.radius >= this.reach) this.active = false;
  }

  private readonly contact = (target: Combatant): void => {
    const { self, combat } = this.ctx;
    if (areAllies(self, target) || this.struck.has(target)) return;
    // A ring on the ground: only what stands near it, not what is flying far above.
    if (Math.abs(target.position.y - this.origin.y) > 2.2) return;
    this.struck.add(target);
    this.spec.damage = this.t.poundRingDamage;
    _chest.set(target.position.x, target.position.y + 0.9, target.position.z);
    _push.subVectors(target.position, this.origin).setY(0);
    if (_push.lengthSq() < 1e-6) _push.set(0, 0, -1);
    combat.dealHit(target, this.spec, _push.normalize(), self.id, HALO_ID, _chest);
  };
}
