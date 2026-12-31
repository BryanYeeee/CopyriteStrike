// A fixed pool of sim projectiles (docs/combat.md §7). Nothing is allocated after init.
import { Vector3 } from 'three';
import type { EventBus } from '../core/EventBus';
import type { GameEvents } from '../core/events';
import { FOOTING } from '../physics/collisionGroups';
import { createHit, type PhysicsQueries } from '../physics/PhysicsWorld';
import { areAllies, createCombatHit, type CombatWorld } from './CombatWorld';
import type { Combatant, HitSpec } from './types';

export const POOL_SIZE = 256;

/** What a kind of projectile does. Read live tuning through getters; never copy it. */
export interface ProjectileKind {
  readonly id: string;
  readonly radius: number;
  /** Seconds of flight with no gravity. */
  readonly straightTime: number;
  /** m/s² after that. */
  readonly gravity: number;
  readonly lifetime: number;
  readonly hit: HitSpec | null;
  /** Leaves a web splat on the world. */
  readonly splat: boolean;
  /** Drawn as a length of web rather than a ball. */
  readonly strand?: boolean;
  /**
   * How it is drawn: 'sheet' is a flat spinning page, 'hidden' is not drawn at all (a prop
   * flies in its place). Default: a ball, or a strand.
   */
  readonly look?: 'sheet' | 'hidden' | 'burst' | 'water' | 'rock' | 'flame' | 'bolt';
  /** Colour of its mesh (0xRRGGBB). */
  readonly tint?: number;
  /** Carries a blinking light. */
  readonly blink?: boolean;
  /** Brightness for fiery shots whose visuals are drawn by their ability. */
  readonly fireLight?: number;
  /** Combatants it flies straight through. */
  spares?(target: Combatant): boolean;
  /** Direct impact damage for kinds that resolve their own hits. */
  coverDamage?(p: Projectile): number;
  onImpact?(p: Projectile, point: Vector3, normal: Vector3 | null, target: Combatant | null): void;
  onExpire?(p: Projectile): void;
}

export interface Projectile {
  alive: boolean;
  visualOnly?: boolean;
  kind: ProjectileKind;
  ownerId: string;
  age: number;
  power: number;
  /** Spawn order, for recycling the oldest. */
  serial: number;
  readonly position: Vector3;
  readonly previous: Vector3;
  readonly velocity: Vector3;
}

const NO_KIND: ProjectileKind = {
  id: '', radius: 0, straightTime: 0, gravity: 0, lifetime: 0, hit: null, splat: false,
};
const _dir = new Vector3();
const _next = new Vector3();
const _point = new Vector3();

export class Projectiles {
  readonly all: readonly Projectile[] = Array.from({ length: POOL_SIZE }, () => ({
    alive: false, kind: NO_KIND, ownerId: '', age: 0, power: 0, serial: 0,
    position: new Vector3(), previous: new Vector3(), velocity: new Vector3(),
  }));
  private readonly kinds = new Map<string, ProjectileKind>();
  private readonly world = createHit();
  private readonly body = createCombatHit();
  private sweepKind: ProjectileKind = NO_KIND;
  private sweepOwner?: Combatant;
  private readonly spares = (candidate: Combatant): boolean =>
    (!!this.sweepOwner && areAllies(this.sweepOwner, candidate)) || (this.sweepKind.spares?.(candidate) ?? false);
  private readonly cover = { kind: '', point: new Vector3(), dir: new Vector3() };
  private cursor = 0;
  private serial = 0;
  onSpawn?: (shot: Projectile) => void;
  onEnd?: (shot: Projectile) => void;

  constructor(
    private readonly physics: PhysicsQueries,
    private readonly combat: CombatWorld,
    private readonly events: EventBus<GameEvents>,
  ) {}

  /** Whether hits of this kind on the world leave a splat. */
  splats(kindId: string): boolean {
    return this.kinds.get(kindId)?.splat ?? false;
  }

  spawn(
    kind: ProjectileKind, origin: Vector3, velocity: Vector3, ownerId: string, power = 0, visualOnly = false,
  ): Projectile {
    const p = this.claim();
    this.end(p);
    if (!visualOnly) this.kinds.set(kind.id, kind);
    p.alive = true;
    p.visualOnly = visualOnly;
    p.kind = kind;
    p.ownerId = ownerId;
    p.age = 0;
    p.power = power;
    p.serial = ++this.serial;
    p.position.copy(origin);
    p.previous.copy(origin);
    p.velocity.copy(velocity);
    if (!visualOnly) this.onSpawn?.(p);
    return p;
  }

  tick(dt: number): void {
    for (const p of this.all) {
      if (p.alive) this.advance(p, dt);
    }
  }

  clearOwner(ownerId: string): void {
    for (const p of this.all) if (p.ownerId === ownerId) this.end(p);
  }

  clear(): void {
    for (const p of this.all) this.end(p);
  }

  end(p: Projectile): void {
    if (!p.alive) return;
    p.alive = false;
    if (!p.visualOnly) this.onEnd?.(p);
  }

  /** A free slot, else the oldest one. */
  private claim(): Projectile {
    let oldest = this.all[0]!;
    for (let i = 0; i < POOL_SIZE; i++) {
      const p = this.all[(this.cursor + i) % POOL_SIZE]!;
      if (!p.alive) {
        this.cursor = (this.cursor + i + 1) % POOL_SIZE;
        return p;
      }
      if (p.serial < oldest.serial) oldest = p;
    }
    return oldest;
  }

  private advance(p: Projectile, dt: number): void {
    const { kind, velocity } = p;
    p.previous.copy(p.position);
    p.age += dt;
    if (p.age > kind.straightTime) velocity.y -= kind.gravity * dt;
    _next.copy(p.position).addScaledVector(velocity, dt);

    if (p.visualOnly) {
      p.position.copy(_next);
      if (p.age >= kind.lifetime) this.end(p);
      return;
    }

    _dir.copy(_next).sub(p.position);
    const length = _dir.length();
    if (length > 0) _dir.divideScalar(length);
    const wall = length > 0 &&
      this.physics.raycast(p.position, _dir, length + kind.radius, FOOTING, this.world)
      ? Math.max(0, this.world.distance - kind.radius) : Infinity;
    this.sweepKind = kind;
    this.sweepOwner = this.combat.get(p.ownerId);
    const struck = this.combat.sweep(p.position, _next, kind.radius, p.ownerId, this.body, this.spares);

    if (struck && this.body.distance <= wall) {
      const target = this.body.combatant!;
      p.position.copy(this.body.point);
      const hit = kind.hit;
      if (hit) this.combat.dealHit(target, hit, velocity, p.ownerId, kind.id, p.position);
      this.impact(p, null, target);
    } else if (wall !== Infinity) {
      _point.copy(p.position).addScaledVector(_dir, this.world.distance);
      p.position.addScaledVector(_dir, wall);
      const n = this.world.normal;
      this.events.emit('combat:impact', {
        kind: kind.id, x: _point.x, y: _point.y, z: _point.z, nx: n.x, ny: n.y, nz: n.z, splat: kind.splat,
      });
      if (this.world.collider !== null) {
        this.cover.kind = kind.id;
        this.cover.point.copy(_point);
        this.cover.dir.copy(_dir);
        this.combat.damageCover(this.world.collider, kind.coverDamage?.(p) ?? kind.hit?.damage ?? 0, this.cover);
      }
      this.impact(p, n, null);
    } else {
      p.position.copy(_next);
      if (p.age < kind.lifetime) return;
      this.end(p);
      kind.onExpire?.(p);
    }
  }

  private impact(p: Projectile, normal: Vector3 | null, target: Combatant | null): void {
    this.end(p);
    p.kind.onImpact?.(p, p.position, normal, target);
  }
}
