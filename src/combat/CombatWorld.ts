// Who can be hit, how to find them, and what a hit does (docs/combat.md §5).
import { Vector3 } from 'three';
import type { EventBus } from '../core/EventBus';
import type { GameEvents } from '../core/events';
import { angleToPoint, pointCapsuleDistance, rayCapsule } from './hitTests';
import { hitstop, hitstun, launchSpeed, launchVelocity, MAX_PERCENT } from './knockback';
import type { CombatTuning } from './tuning';
import type { Combatant, CombatHit, HitSpec } from './types';

const _a = new Vector3();
const _b = new Vector3();
const _dir = new Vector3();
const _center = new Vector3();
const _launch = new Vector3();

/** Puts the combatant's capsule axis in `_a`–`_b`. */
function axis(c: Combatant): void {
  _a.copy(c.position).y += c.radius;
  _b.copy(c.position).y += c.height - c.radius;
}

export function createCombatHit(): CombatHit {
  return { combatant: null, distance: 0, point: new Vector3() };
}

export class CombatWorld {
  private readonly list: Combatant[] = [];

  constructor(
    private readonly tuning: CombatTuning,
    private readonly events: EventBus<GameEvents>,
  ) {}

  get all(): readonly Combatant[] {
    return this.list;
  }

  add(c: Combatant): void {
    this.list.push(c);
  }

  remove(c: Combatant): void {
    const i = this.list.indexOf(c);
    if (i >= 0) this.list.splice(i, 1);
  }

  /** The nearest combatant along the ray. The level is not considered. */
  raycast(
    origin: Vector3, dir: Vector3, maxDistance: number, ignoreId: string, out: CombatHit,
  ): boolean {
    return this.cast(origin, dir, maxDistance, 0, ignoreId, out);
  }

  /** A sphere moving from `from` to `to`; `out.distance` is how far it got. */
  sweep(from: Vector3, to: Vector3, radius: number, ignoreId: string, out: CombatHit): boolean {
    _dir.copy(to).sub(from);
    const length = _dir.length();
    if (length > 0) _dir.divideScalar(length);
    return this.cast(from, _dir, length, radius, ignoreId, out);
  }

  /** The visible combatant closest to the middle of the cone. */
  findInCone(
    origin: Vector3, dir: Vector3, maxAngleDeg: number, maxDistance: number, ignoreId: string,
    visible: (c: Combatant) => boolean,
  ): Combatant | null {
    let best: Combatant | null = null;
    let bestAngle = (maxAngleDeg * Math.PI) / 180;
    for (const c of this.list) {
      if (c.id === ignoreId) continue;
      _center.copy(c.position).y += c.height / 2;
      if (_center.distanceTo(origin) > maxDistance) continue;
      const angle = angleToPoint(origin, dir, _center);
      if (angle > bestAngle || !visible(c)) continue;
      best = c;
      bestAngle = angle;
    }
    return best;
  }

  forEachInRadius(
    center: Vector3, radius: number, ignoreId: string,
    fn: (c: Combatant, distance: number) => void,
  ): void {
    for (const c of this.list) {
      if (c.id === ignoreId) continue;
      axis(c);
      const distance = Math.max(0, pointCapsuleDistance(center, _a, _b, c.radius));
      if (distance <= radius) fn(c, distance);
    }
  }

  /** `dir` is the way the hit travels; `at` is where it landed. */
  dealHit(
    target: Combatant, spec: HitSpec, dir: Vector3, source: string, ability: string, at: Vector3,
  ): void {
    const t = this.tuning;
    target.percent = Math.min(MAX_PERCENT, target.percent + spec.damage);
    const speed = launchSpeed(spec, target.percent, target.weight, t.knockbackScale);

    // A straight-down or straight-up hit pushes away from where it landed, else where it faces.
    _center.set(dir.x, 0, dir.z);
    if (_center.lengthSq() < 1e-8) _center.copy(target.position).sub(at).setY(0);
    if (_center.lengthSq() < 1e-8) {
      _center.set(-Math.sin(target.facingYaw), 0, -Math.cos(target.facingYaw));
    }
    _center.normalize();
    launchVelocity(_center.x, _center.z, spec.launchAngle, speed, _launch);
    target.launch(
      _launch,
      hitstun(speed, t.hitstunPerSpeed, spec.stun),
      hitstop(spec.damage, t.hitstopBase, t.hitstopPerDamage),
      spec.effect,
    );
    this.events.emit('combat:hit', {
      source, target: target.id, ability, damage: spec.damage, percent: target.percent,
      launchSpeed: speed, x: at.x, y: at.y, z: at.z,
    });
  }

  private cast(
    origin: Vector3, dir: Vector3, maxDistance: number, inflate: number, ignoreId: string,
    out: CombatHit,
  ): boolean {
    let nearest = Infinity;
    for (const c of this.list) {
      if (c.id === ignoreId) continue;
      axis(c);
      const t = rayCapsule(origin, dir, maxDistance, _a, _b, c.radius + inflate);
      if (t < 0 || t >= nearest) continue;
      nearest = t;
      out.combatant = c;
    }
    if (nearest === Infinity) return false;
    out.distance = nearest;
    out.point.copy(origin).addScaledVector(dir, nearest);
    return true;
  }
}
