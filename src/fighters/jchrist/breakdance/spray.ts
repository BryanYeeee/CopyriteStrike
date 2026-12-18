// The pages Breakdance throws, and the sweep that backs them up (docs/characters/j-christ.md §7.3).
// Two sources with one rule set: from him (book in hand, a page every `pageInterval` along his
// spin) and from the hovering book (`pagesPerTurn` a revolution from its blade ends, in its own
// spin direction, capped at `pageMaxRate`). Each tick the source also sweeps the arc it turned
// through: whoever is in that wedge within reach is hit, once per `pageSweepRehit`.
import { Vector3 } from 'three';
import { chestOf } from '../../../combat/hitTests';
import type { ProjectileKind } from '../../../combat/Projectiles';
import type { Combatant, HitSpec } from '../../../combat/types';
import { yawFromDirection } from '../../../movement/states/common';
import { SOLIDS } from '../../../physics/collisionGroups';
import { createHit } from '../../../physics/PhysicsWorld';
import type { AbilityContext } from '../../types';
import { handPoint } from '../aiming';
import type { Book } from '../book/Book';
import { elevationJitter, yawJitter } from './pageJitter';
import type { BreakdanceTuning } from './tuning';

const PAGE_IVORY = 0xf5ead0;
const TAU = Math.PI * 2;
/** Targets remembered for the sweep's re-hit rule. */
const REMEMBERED = 24;
/** Pages thrown at once may bank this many, so a lag spike does not dump a burst. */
const MAX_BANK = 2;
/** How far inside the blade ends pages leave (share of the disc radius). */
const BLADE_END = 0.9;

const _from = new Vector3();
const _velocity = new Vector3();
const _dir = new Vector3();
const _chest = new Vector3();
const _centre = new Vector3();
const _blocked = createHit();

/** Radians wrapped to [0, 2π). */
const wrap = (a: number): number => ((a % TAU) + TAU) % TAU;

/** A page kind whose size is read live, scaled by `scale()` (the book's blessing, or 1 from him). */
function pageKind(id: string, t: BreakdanceTuning, scale: () => number): ProjectileKind {
  const hit: HitSpec = { damage: 0, baseKnockback: 0, knockbackGrowth: 0, launchAngle: 0 };
  return {
    id, straightTime: 0, splat: false, look: 'sheet', tint: PAGE_IVORY,
    get radius() { return t.pageRadius * scale(); },
    get gravity() { return t.pageGravity; },
    get lifetime() { return t.pageLifetime; },
    get hit() {
      hit.damage = t.pageDamage;
      hit.baseKnockback = t.pageBaseKnockback;
      hit.knockbackGrowth = t.pageKnockbackGrowth;
      hit.launchAngle = t.pageLaunchAngle;
      return hit;
    },
  };
}

export interface Body {
  facingYaw: number;
  feet: Vector3;
  /** The windmill's spin angle now and one tick ago (rad). */
  angle: number;
  previousAngle: number;
  airborne: boolean;
}

export class PageSpray {
  readonly fromHim: ProjectileKind;
  readonly fromBook: ProjectileKind;
  /** The book's size multiplier from blessings; pages from it grow with it. */
  private bookScale = 1;
  private index = 0;
  private clock = 0;
  private time = 0;
  private bank = 0;
  private bookTurned = 0;
  private lastBookAngle = 0;
  private readonly targets: (Combatant | null)[] = new Array(REMEMBERED).fill(null);
  private readonly hitAt = new Array<number>(REMEMBERED).fill(0);
  private readonly sweepHit: HitSpec = { damage: 0, baseKnockback: 0, knockbackGrowth: 0, launchAngle: 0 };
  private ctx!: AbilityContext;
  private source = new Vector3();
  private reach = 0;
  private yaw0 = 0;
  private yaw1 = 0;
  private readonly strike = (c: Combatant): void => this.strikeIfInArc(c);

  constructor(private readonly t: BreakdanceTuning) {
    this.fromHim = pageKind('page', t, () => 1);
    this.fromBook = pageKind('pageBook', t, () => this.bookScale);
  }

  reset(): void {
    this.index = 0;
    this.clock = 0;
    this.bank = 0;
    this.bookTurned = 0;
    this.targets.fill(null);
  }

  /** Called once as the dance starts, so the book's spin counts from here. */
  begin(): void {
    this.reset();
    this.lastBookAngle = NaN;
  }

  /** One tick of spraying and sweeping. `book` is the book if it is out of his hand, else null. */
  tick(ctx: AbilityContext, dt: number, body: Body, book: Book | null): void {
    this.ctx = ctx;
    this.time += dt;
    if (book) this.fromBookBlades(dt, book);
    else this.fromHimself(dt, body);
  }

  private fromHimself(dt: number, b: Body): void {
    const t = this.t;
    this.clock += dt;
    while (this.clock >= t.pageInterval) {
      this.clock -= t.pageInterval;
      const i = this.index++;
      const yaw = b.facingYaw + b.angle + (yawJitter(i, t.pageSpread) * Math.PI) / 180;
      const lift = ((t.pageLift + elevationJitter(i, t.pageSpread)) * Math.PI) / 180;
      const height = b.airborne ? this.ctx.def.body.standingHeight : this.ctx.def.body.lowHeight;
      handPoint(b.feet, b.facingYaw + b.angle, height, 'L', _from);
      this.throwPage(this.fromHim, _from, yaw, lift, t.pageSpeed);
    }
    this.source.set(b.feet.x, b.feet.y + (b.airborne ? 1 : 0.5), b.feet.z);
    this.sweep(b.facingYaw + b.previousAngle, b.facingYaw + b.angle, t.pageSweepReach);
  }

  /** Pages leave from the two ends of the spinning blade, along its spin. */
  private fromBookBlades(dt: number, book: Book): void {
    const t = this.t;
    this.bookScale = book.sizeMultiplier;
    const theta = book.spinAngle;
    if (Number.isNaN(this.lastBookAngle)) this.lastBookAngle = theta;
    this.bank = Math.min(MAX_BANK, this.bank + t.pageMaxRate * dt);
    this.bookTurned += theta - this.lastBookAngle;
    const step = TAU / t.pagesPerTurn;
    const reach = book.bladeRadius * BLADE_END;
    // Faster book, faster pages (at least as fast as the unblessed spin).
    const speed = t.pageSpeed * Math.max(1, book.spinRate / TAU / Math.max(1e-3, book.baseHoverSpin));
    while (this.bookTurned >= step) {
      this.bookTurned -= step;
      if (this.bank < 1) continue;
      this.bank -= 1;
      const i = this.index++;
      const sign = i % 2 === 0 ? 1 : -1;
      // The blade's long axis points (sin θ, cos θ); its ends move along (cos θ, -sin θ).
      const a = theta - this.bookTurned;
      _from.set(book.position.x + Math.sin(a) * reach * sign, book.position.y, book.position.z + Math.cos(a) * reach * sign);
      const along = yawFromDirection(Math.cos(a) * sign, -Math.sin(a) * sign);
      const yaw = along + (yawJitter(i, t.pageSpread) * Math.PI) / 180;
      const lift = ((t.pageLift + elevationJitter(i, t.pageSpread)) * Math.PI) / 180;
      this.throwPage(this.fromBook, _from, yaw, lift, speed);
    }
    this.lastBookAngle = theta;
    this.source.copy(book.position);
    const sweepReach = t.pageSweepReach * book.sizeMultiplier;
    const before = theta - book.spinRate * dt;
    this.sweep(before, theta, sweepReach);
    this.sweep(before + Math.PI, theta + Math.PI, sweepReach);
  }

  private throwPage(kind: ProjectileKind, from: Vector3, yaw: number, lift: number, speed: number): void {
    const flat = Math.cos(lift) * speed;
    _velocity.set(-Math.sin(yaw) * flat, Math.sin(lift) * speed, -Math.cos(yaw) * flat);
    this.ctx.projectiles.spawn(kind, from, _velocity, this.ctx.self.id);
  }

  /** Hits everyone within reach whose bearing from the source lies in the arc swept this tick. */
  private sweep(yaw0: number, yaw1: number, reach: number): void {
    if (reach <= 0) return;
    this.reach = reach;
    this.yaw0 = yaw0;
    this.yaw1 = yaw1;
    this.ctx.combat.forEachInRadius(this.source, reach, this.ctx.self.id, this.strike);
  }

  private strikeIfInArc(c: Combatant): void {
    const t = this.t;
    chestOf(c, _chest);
    _dir.copy(_chest).sub(this.source);
    const distance = _dir.length();
    if (distance > this.reach) return;
    const arc = wrap(this.yaw1 - this.yaw0);
    const bearing = wrap(yawFromDirection(_dir.x, _dir.z) - this.yaw0);
    if (bearing > arc && distance > 0.5) return;
    if (!this.mayHit(c)) return;
    // Walls stop it.
    _centre.copy(this.source);
    if (distance > 0.5 && this.ctx.physics.raycast(_centre, _dir.normalize(), distance - 0.3, SOLIDS, _blocked)) return;
    const hit = this.sweepHit;
    hit.damage = t.pageSweepDamage;
    hit.baseKnockback = t.pageBaseKnockback;
    hit.knockbackGrowth = t.pageKnockbackGrowth;
    hit.launchAngle = t.pageLaunchAngle;
    _dir.copy(_chest).sub(this.source);
    this.ctx.combat.dealHit(c, hit, _dir, this.ctx.self.id, 'jchrist.breakdance', _chest);
  }

  /** At most once per `pageSweepRehit` per target. */
  private mayHit(c: Combatant): boolean {
    let slot = this.targets.indexOf(c);
    if (slot < 0) {
      slot = this.targets.indexOf(null);
      if (slot < 0) slot = this.hitAt.indexOf(Math.min(...this.hitAt));
      this.targets[slot] = c;
      this.hitAt[slot] = -Infinity;
    }
    if (this.time - this.hitAt[slot]! < this.t.pageSweepRehit) return false;
    this.hitAt[slot] = this.time;
    return true;
  }
}
