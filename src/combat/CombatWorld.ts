// Who can be hit, how to find them, and what a hit does (docs/combat.md §5).
import { Vector3 } from 'three';
import type { EventBus } from '../core/EventBus';
import type { GameEvents } from '../core/events';
import { CombatEffects, type CombatEffectsView, type PeriodicKind, type TimedEffect } from './CombatEffects';
import { angleToPoint, pointCapsuleDistance, rayCapsule } from './hitTests';
import { hitstop, hitstun, launchSpeed, launchVelocity, MAX_PERCENT } from './knockback';
import type { CombatTuning } from './tuning';
import type { Combatant, CombatHit, CombatIdentity, HitSpec, CoverHit } from './types';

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

export function areAllies(a: CombatIdentity, b: CombatIdentity): boolean {
  return a.id !== b.id && a.teamId !== undefined && a.teamId === b.teamId;
}

export class CombatWorld {
  get aimRange(): number { return this.tuning.aimRange; }

  private readonly list: Combatant[] = [];
  private readonly byId = new Map<string, Combatant>();
  private readonly effects = new CombatEffects();
  relayEffect?: (targetId: string, effect: TimedEffect) => boolean;
  private readonly breakables = new Map<number, (damage: number, hit?: CoverHit) => void>();

  registerBreakable(handle: number, hit: (damage: number, info?: CoverHit) => void): () => void {
    this.breakables.set(handle, hit);
    return () => this.breakables.delete(handle);
  }

  damageCover(handle: number, damage: number, info?: CoverHit): void {
    if (damage > 0) this.breakables.get(handle)?.(damage, info);
  }

  private readonly sightBlockers = new Map<(origin: Vector3, dir: Vector3, max: number) => number, string | undefined>();

  addSightBlocker(
    blocker: (origin: Vector3, dir: Vector3, max: number) => number, ownerId?: string,
  ): () => void {
    this.sightBlockers.set(blocker, ownerId);
    return () => this.sightBlockers.delete(blocker);
  }

  sightDistance(origin: Vector3, dir: Vector3, max: number, viewerId?: string): number {
    let distance = max;
    for (const [blocker, owner] of this.sightBlockers) {
      if (owner === undefined || owner !== viewerId) distance = Math.min(distance, blocker(origin, dir, distance));
    }
    return distance;
  }

  constructor(
    private readonly tuning: CombatTuning,
    private readonly events: EventBus<GameEvents>,
  ) {
    events.on('combat:reset', ({ target }) => this.effects.clear(target));
  }

  applyEffect(targetId: string, sourceId: string, effect: TimedEffect): void {
    if (!this.get(sourceId) || this.relayEffect?.(targetId, effect)) return;
    this.applyRelayedEffect(targetId, sourceId, effect);
  }

  applyRelayedEffect(targetId: string, sourceId: string, effect: TimedEffect): void {
    if (this.get(targetId)) this.effects.apply(targetId, sourceId, effect);
  }

  effectsFor(targetId: string): CombatEffectsView {
    return this.effects.get(targetId);
  }

  tickEffects(dt: number): void {
    this.effects.tick(dt, this.applyPeriodic);
  }

  private readonly applyPeriodic = (id: string, kind: PeriodicKind, amount: number, source: string): void => {
    const target = this.get(id);
    if (!target) return;
    if (kind === 'regen') this.heal(target, amount, source);
    else this.damagePercent(target, kind === 'curse' ? amount * this.tuning.curseDamage : amount, source, kind);
  };

  heal(target: Combatant, amount: number, _sourceId: string): number {
    if (target.defeated) return 0;
    const healed = Math.min(target.percent, Math.max(0, amount));
    target.percent -= healed;
    return healed;
  }

  private effectiveDamage(target: Combatant, amount: number, source: string): number {
    return this.effects.absorb(target.id, Math.max(0, amount) * (1 + this.effects.get(source).damageBoost));
  }

  damagePercent(target: Combatant, amount: number, source: string, ability: string): number {
    if (target.defeated || target.shielded) return 0;
    const before = target.percent;
    target.percent = Math.min(MAX_PERCENT, before + this.effectiveDamage(target, amount, source));
    const damage = target.percent - before;
    if (damage > 0) this.events.emit('combat:hit', {
      source, target: target.id, ability, damage, percent: target.percent, ko: target.defeated, launchSpeed: 0,
      x: target.position.x, y: target.position.y + target.height / 2, z: target.position.z,
    });
    return damage;
  }

  push(target: Combatant, direction: Vector3, speed: number): void {
    if (speed <= 0 || direction.lengthSq() < 1e-8) return;
    _launch.copy(direction).normalize().multiplyScalar(speed);
    target.launch(_launch, hitstun(speed, this.tuning.hitstunPerSpeed), 0);
  }

  get all(): readonly Combatant[] {
    return this.list;
  }

  get(id: string): Combatant | undefined {
    return this.byId.get(id);
  }

  add(c: Combatant): void {
    if (this.get(c.id)) throw new Error(`Duplicate combatant "${c.id}"`);
    this.byId.set(c.id, c);
    this.list.push(c);
  }

  remove(c: Combatant): void {
    // Hordes despawn in reverse insertion order.
    const i = this.list.lastIndexOf(c);
    if (i < 0) return;
    this.byId.delete(c.id);
    this.list.splice(i, 1);
    this.effects.clear(c.id);
  }

  /** The nearest combatant along the ray. The level is not considered. */
  raycast(
    origin: Vector3, dir: Vector3, maxDistance: number, ignoreId: string, out: CombatHit,
  ): boolean {
    return this.cast(origin, dir, maxDistance, 0, ignoreId, out);
  }

  /** A sphere moving from `from` to `to`; `out.distance` is how far it got. */
  sweep(
    from: Vector3, to: Vector3, radius: number, ignoreId: string, out: CombatHit,
    spares?: (target: Combatant) => boolean,
  ): boolean {
    _dir.copy(to).sub(from);
    const length = _dir.length();
    if (length > 0) _dir.divideScalar(length);
    return this.cast(from, _dir, length, radius, ignoreId, out, spares);
  }

  /** The visible combatant closest to the middle of the cone. */
  findInCone(
    origin: Vector3, dir: Vector3, maxAngleDeg: number, maxDistance: number, ignoreId: string,
    visible: (c: Combatant) => boolean,
  ): Combatant | null {
    let best: Combatant | null = null;
    let bestAngle = (maxAngleDeg * Math.PI) / 180;
    for (const c of this.list) {
      if (c.id === ignoreId || c.defeated) continue;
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
      if (c.id === ignoreId || c.defeated) continue;
      axis(c);
      const distance = Math.max(0, pointCapsuleDistance(center, _a, _b, c.radius));
      if (distance <= radius) fn(c, distance);
    }
  }

  private readonly adjustedHit: HitSpec = { damage: 0, baseKnockback: 0, knockbackGrowth: 0, launchAngle: 0 };

  /** `dir` is the way the hit travels; `at` is where it landed. */
  /** The `HitSpec.stun` that makes a launch at `speed` last `seconds` of hitstun in all. */
  stunFor(seconds: number, speed: number): number {
    return seconds - speed * this.tuning.hitstunPerSpeed;
  }

  dealHit(
    target: Combatant, spec: HitSpec, dir: Vector3, source: string, ability: string, at: Vector3,
  ): void {
    if (target.defeated) return;
    if (target.shielded) {
      target.blocked?.(at);
      return;
    }
    const t = this.tuning;
    const damage = this.effectiveDamage(target, spec.damage, source);
    target.percent = Math.min(MAX_PERCENT, target.percent + damage);
    Object.assign(this.adjustedHit, spec);
    this.adjustedHit.damage = damage;
    this.adjustedHit.fixedLaunch = spec.fixedLaunch;
    let speed = launchSpeed(this.adjustedHit, target.percent, target.weight, t.knockbackScale);
    // Yanks and other exact launches stay exact.
    if (!spec.fixedLaunch) speed *= 1 + this.effects.get(target.id).curse * t.curseKnockback;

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
      hitstop(damage, t.hitstopBase, t.hitstopPerDamage),
      spec.effect,
      spec.landing,
    );
    this.events.emit('combat:hit', {
      source, target: target.id, ability, damage, percent: target.percent, ko: target.defeated,
      launchSpeed: speed, x: at.x, y: at.y, z: at.z, sparkColor: spec.sparkColor,
    });
  }

  private cast(
    origin: Vector3, dir: Vector3, maxDistance: number, inflate: number, ignoreId: string,
    out: CombatHit, spares?: (target: Combatant) => boolean,
  ): boolean {
    let nearest = Infinity;
    // Cheap swept bounds before the exact ray/capsule calculation.
    const dx = dir.x * maxDistance, dz = dir.z * maxDistance;
    const x0 = origin.x + Math.min(0, dx) - inflate, x1 = origin.x + Math.max(0, dx) + inflate;
    const z0 = origin.z + Math.min(0, dz) - inflate, z1 = origin.z + Math.max(0, dz) + inflate;
    for (const c of this.list) {
      if (c.id === ignoreId || c.defeated) continue;
      const p = c.position;
      if (p.x < x0 - c.radius || p.x > x1 + c.radius || p.z < z0 - c.radius || p.z > z1 + c.radius) continue;
      if (spares?.(c)) continue;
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
