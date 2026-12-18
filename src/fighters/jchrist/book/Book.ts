// The thrown book (docs/characters/j-christ.md §6): pure sim, a phase machine, no teleports.
//   held ──throw──▶ out ──(a full loop, a wall, recall)──▶ back ──(near the catch point)──▶ held
// Out, it flies a circle that starts to his right and turns left through the aim: the far point
// is `bookReach` ahead. It skims floors and ceilings and stops dead at walls. While `keep` is set,
// the end of the outward leg (or a return in progress) stops it where it is and it hovers.
import { MathUtils, Vector3 } from 'three';
import type { CombatWorld } from '../../../combat/CombatWorld';
import { distanceToSegment } from '../../../combat/hitTests';
import type { Combatant, HitSpec } from '../../../combat/types';
import { moveToward } from '../../../core/math';
import { SOLIDS } from '../../../physics/collisionGroups';
import { createHit, type PhysicsQueries } from '../../../physics/PhysicsWorld';
import { discOverlaps, discRadius, MODEL_HALF_WIDTH } from './disc';
import type { BookTuning } from './tuning';

export type BookPhase = 'held' | 'out' | 'hover' | 'back';
export const BOOK_ABILITY = 'jchrist.book';

const UP = new Vector3(0, 1, 0);
const DOWN = new Vector3(0, -1, 0);
const TAU = Math.PI * 2;
/** Time constant of the size easing when it is blessed (s): settled in about 0.25 s. */
const SIZE_EASE = 0.07;
/** The speed-up never goes past this many doublings. */
const MAX_DOUBLINGS = 6;
const _dir = new Vector3();
const _want = new Vector3();
const _axis = new Vector3();
const _next = new Vector3();
const _normal = new Vector3();

export class Book {
  phase: BookPhase = 'held';
  readonly position = new Vector3();
  readonly previous = new Vector3();
  readonly velocity = new Vector3();
  scale = 1;
  /** Seconds since the throw. */
  flightTime = 0;
  /** Set each tick by the ability: stay out (hover) instead of coming home. */
  keep = false;
  /** Spin about the vertical (rad) and its rate (rad/s), for drawing. */
  spinAngle = 0;
  spinRate = 0;
  /** Holy flasks that have hit it while it hovers, and wine's extra spin (rev/s). */
  blessing = 0;
  wineBoost = 0;
  /** Spin turned since its last round of hits (rad): a half turn clears them. */
  private halfTurn = 0;
  private phaseTime = 0;
  /** The loop's turning axis, and how far round it has gone (rad). */
  private readonly axis = new Vector3(0, 1, 0);
  private turned = 0;
  /** A wall stopped it: the way home starts from rest. */
  private restart = false;
  private readonly world = createHit();
  private readonly surface = createHit();
  private readonly touched: Combatant[] = [];
  private readonly hit: HitSpec = { damage: 0, baseKnockback: 0, knockbackGrowth: 0, launchAngle: 0 };
  private readonly catchPoint = new Vector3();
  private ownerId = '';
  private readonly touch = (c: Combatant): void => this.strike(c);

  constructor(
    private readonly tuning: BookTuning,
    private readonly physics: PhysicsQueries,
    private readonly combat: CombatWorld,
  ) {}

  /** The sphere it collides with: as wide as the book, so a huge one still fits a corridor. */
  get collisionRadius(): number {
    return MODEL_HALF_WIDTH * this.scale;
  }

  /** Its size multiplier from blessings, capped. */
  get sizeMultiplier(): number {
    return Math.min(this.tuning.bookBlessMax, 1 + this.tuning.bookBlessGrow * this.blessing);
  }

  /** The size it grows to while out. */
  get maxScale(): number {
    return this.tuning.bookMaxScale * this.sizeMultiplier;
  }

  /** Half its stretched length now: the radius of its hit disc (m). */
  get bladeRadius(): number {
    return discRadius(this.scale, this.tuning.bookLength);
  }

  /** Its hover spin before any wine (rev/s). */
  get baseHoverSpin(): number {
    return this.tuning.bookHoverSpin;
  }

  /** Hover spin in rev/s: its own plus wine's, capped. */
  get hoverSpin(): number {
    const t = this.tuning;
    return Math.min(t.bookHoverSpinMax, t.bookHoverSpin + this.wineBoost);
  }

  /** A holy flask hit it: bigger. Only counts while it hovers. */
  bless(): void {
    if (this.phase === 'hover') this.blessing++;
  }

  /** A wine flask hit it: faster. */
  addWine(): void {
    if (this.phase === 'hover') this.wineBoost += this.tuning.bookWineSpin;
  }

  /** `aim` is where he is aiming (pitch included); `right` is his right, horizontal. */
  throw(origin: Vector3, aim: Vector3, right: Vector3): void {
    const yaw = MathUtils.degToRad(this.tuning.bookLaunchYaw);
    this.phase = 'out';
    this.phaseTime = this.flightTime = 0;
    this.scale = 1;
    this.spinAngle = 0;
    this.turned = 0;
    this.restart = false;
    this.blessing = this.wineBoost = 0;
    this.touched.length = 0;
    this.position.copy(origin);
    this.previous.copy(origin);
    _dir.copy(aim).normalize();
    // It leaves toward his right, then turns left through the aim, in the plane of the two.
    this.velocity.copy(_dir).multiplyScalar(Math.cos(yaw)).addScaledVector(right, Math.sin(yaw));
    this.velocity.normalize().multiplyScalar(this.tuning.bookSpeed);
    this.axis.crossVectors(right, _dir);
    if (this.axis.lengthSq() < 1e-8) this.axis.copy(UP);
    this.axis.normalize();
  }

  /** Sends it home early. Only meaningful while it is out. */
  recall(): void {
    if (this.phase === 'out' || this.phase === 'hover') this.toBack();
  }

  reset(): void {
    this.phase = 'held';
    this.scale = 1;
    this.keep = false;
    this.spinRate = 0;
    this.restart = false;
    this.blessing = this.wineBoost = 0;
    this.velocity.set(0, 0, 0);
    this.touched.length = 0;
  }

  /** Returns true on the tick it is caught. `catchPoint` is where his chest is now. */
  tick(dt: number, catchPoint: Vector3, ownerId: string): boolean {
    if (this.phase === 'held') return false;
    this.ownerId = ownerId;
    this.catchPoint.copy(catchPoint);
    this.previous.copy(this.position);
    this.phaseTime += dt;
    this.flightTime += dt;
    if (this.phase === 'back' && this.keep) this.toHover();
    if (this.phase === 'out') this.fly(dt);
    else if (this.phase === 'hover') this.hover(dt);
    else this.returnHome(dt);
    const hovering = this.phase === 'hover';
    this.spinRate = (hovering ? this.hoverSpin : this.tuning.bookSpin) * Math.PI * 2;
    this.spinAngle += this.spinRate * dt;
    if (hovering) {
      // Once per half turn per target: both ends of the blade sweep past.
      this.halfTurn += this.spinRate * dt;
      while (this.halfTurn >= Math.PI) {
        this.halfTurn -= Math.PI;
        this.touched.length = 0;
      }
    }

    const t = this.tuning;
    // A sphere that holds the whole disc; each candidate is then tested against the disc itself.
    this.combat.forEachInRadius(
      this.position, Math.hypot(discRadius(this.scale, t.bookLength), t.bookRadius * this.scale),
      ownerId, this.touch,
    );
    if (this.phase === 'back' &&
      distanceToSegment(this.catchPoint, this.previous, this.position) <= this.tuning.bookCatchRadius) {
      this.phase = 'held';
      this.scale = 1;
      this.restart = false;
      this.blessing = this.wineBoost = 0;
      return true;
    }
    return false;
  }

  /** The loop: turn the velocity about the plane's normal, one full circle, then it is home. */
  private fly(dt: number): void {
    const t = this.tuning;
    const turn = Math.min((t.bookSpeed / (t.bookReach / 2)) * dt, TAU - this.turned);
    this.turned += turn;
    this.velocity.applyAxisAngle(this.axis, turn).setLength(t.bookSpeed);
    this.scale = moveToward(this.scale, t.bookMaxScale, (t.bookMaxScale - 1) / Math.max(t.bookGrowTime, 0.01) * dt);

    const length = t.bookSpeed * dt;
    _dir.copy(this.velocity).normalize();
    const radius = this.collisionRadius;
    if (this.physics.castSphere(this.position, radius, _dir, length, SOLIDS, this.world)) {
      if (this.world.collider !== null) this.combat.damageCover(this.world.collider, t.bookDamage);
      const distance = Math.max(0, this.world.distance);
      this.position.addScaledVector(_dir, distance);
      _normal.copy(this.world.normal);
      if (Math.abs(_normal.y) > 0.5) this.skimSurface(_normal, length - distance, radius);
      else {
        this.stop();
        return;
      }
    } else this.position.add(_next.copy(this.velocity).multiplyScalar(dt));
    if (this.turned >= TAU - 1e-6) this.endOut();
    // Held out: it stops at the far point, or where it is if already past it.
    else if (this.keep && this.turned >= Math.PI - 1e-6) this.toHover();
  }

  /**
   * A floor or ceiling does not stop it or bounce it: it is held its radius off the surface, the
   * part of its velocity into the surface is dropped, and the loop goes on turning about the
   * world's up axis.
   */
  private skimSurface(normal: Vector3, remaining: number, radius: number): void {
    const floor = normal.y > 0;
    if (this.physics.raycast(this.position, floor ? DOWN : UP, radius + 1, SOLIDS, this.surface)) {
      const surfaceY = this.position.y + (floor ? -this.surface.distance : this.surface.distance);
      this.position.y = floor ? surfaceY + radius : surfaceY - radius;
    }
    const into = this.velocity.dot(normal);
    if (into < 0) this.velocity.addScaledVector(normal, -into);
    if (this.velocity.lengthSq() < 1e-8) this.velocity.set(0, 0, -1);
    this.velocity.setLength(this.tuning.bookSpeed);
    this.axis.copy(UP);
    if (remaining > 0) this.position.addScaledVector(_dir.copy(this.velocity).normalize(), remaining);
  }

  /** A wall: dead stop where it touched. Hover if asked to stay out, else home from rest. */
  private stop(): void {
    this.velocity.set(0, 0, 0);
    this.restart = true;
    this.endOut();
  }

  /** Steers toward the catch point in an arc, ignoring the world. */
  private returnHome(dt: number): void {
    const t = this.tuning;
    const late = Math.min(MAX_DOUBLINGS, Math.max(0, this.phaseTime - t.bookReturnTime));
    const boost = 2 ** late;
    // After a wall it leaves from rest, reaching full speed over `bookRestartTime`.
    const ramp = this.restart ? MathUtils.clamp(this.phaseTime / Math.max(t.bookRestartTime, 1e-3), 0, 1) : 1;
    _want.copy(this.catchPoint).sub(this.position);
    const distance = _want.length();
    if (distance > 1e-6) _want.divideScalar(distance);
    else _want.copy(_dir.copy(this.velocity).normalize());

    _dir.copy(this.velocity);
    if (_dir.lengthSq() < 1e-8) _dir.copy(_want);
    _dir.normalize();
    const angle = Math.acos(MathUtils.clamp(_dir.dot(_want), -1, 1));
    const limit = MathUtils.degToRad(t.bookReturnTurn) * boost * dt;
    if (angle <= limit) _dir.copy(_want);
    else {
      _axis.crossVectors(_dir, _want);
      if (_axis.lengthSq() < 1e-8) _axis.copy(UP);
      _dir.applyAxisAngle(_axis.normalize(), limit);
    }
    this.velocity.copy(_dir).multiplyScalar(t.bookReturnSpeed * boost * ramp);
    this.position.addScaledVector(this.velocity, dt);

    const target = 1 + (this.maxScale - 1) *
      MathUtils.clamp((distance - t.bookCatchRadius) / t.bookShrinkDistance, 0, 1);
    this.scale = moveToward(this.scale, target, (t.bookMaxScale - 1) / Math.max(t.bookGrowTime, 0.01) * dt);
  }

  /** The outward leg is over: hover if asked to stay out, else come home. */
  private endOut(): void {
    if (this.keep) this.toHover();
    else this.toBack();
  }

  private toHover(): void {
    this.phase = 'hover';
    this.phaseTime = this.halfTurn = 0;
    this.velocity.set(0, 0, 0);
    this.touched.length = 0;
  }

  private hover(dt: number): void {
    if (!this.keep) {
      this.toBack();
      return;
    }
    // Eases to its blessed size over about a quarter of a second.
    const target = this.maxScale;
    this.scale = Math.abs(target - this.scale) < 1e-3 ? target
      : this.scale + (target - this.scale) * (1 - Math.exp(-dt / SIZE_EASE));
  }

  private toBack(): void {
    this.phase = 'back';
    this.phaseTime = 0;
    this.touched.length = 0; // a second pass: each combatant can be hit once more
  }

  private strike(c: Combatant): void {
    if (this.touched.includes(c)) return;
    const t = this.tuning;
    const { x, y, z } = this.position;
    const radius = discRadius(this.scale, t.bookLength);
    if (!discOverlaps(x, y, z, radius, t.bookRadius * this.scale,
      c.position.x, c.position.y, c.position.z, c.height, c.radius)) return;
    this.touched.push(c);
    const out = this.phase === 'out';
    const hover = this.phase === 'hover';
    const h = this.hit;
    h.damage = hover ? t.bookHoverDamage : out ? t.bookDamage : t.bookReturnDamage;
    h.baseKnockback = t.bookBaseKnockback;
    h.knockbackGrowth = t.bookKnockbackGrowth;
    h.launchAngle = t.bookLaunchAngle;
    // Out, it launches along its travel; back, toward him.
    if (out) _dir.copy(this.velocity);
    else if (hover) _dir.copy(c.position).sub(this.position); // thrown clear of it
    else _dir.copy(this.catchPoint).sub(c.position);
    this.combat.dealHit(c, h, _dir, this.ownerId, BOOK_ABILITY, this.position);
  }
}
