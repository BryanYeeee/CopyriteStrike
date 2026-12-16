// The thrown book (docs/j-christ-kit.md §6): pure sim, a phase machine, no teleports.
//   held ──throw──▶ out ──(time, a wall, recall)──▶ back ──(near the catch point)──▶ held
// While `keep` is set, the end of the outward leg (or a return in progress) stops it where it is
// and it hovers, spinning fast with a wide hit area, until `keep` is cleared.
import { MathUtils, Vector3 } from 'three';
import type { CombatWorld } from '../../../combat/CombatWorld';
import { distanceToSegment } from '../../../combat/hitTests';
import type { Combatant, HitSpec } from '../../../combat/types';
import { moveToward } from '../../../core/math';
import { SOLIDS } from '../../../physics/collisionGroups';
import { createHit, type PhysicsQueries } from '../../../physics/PhysicsWorld';
import type { BookTuning } from './tuning';

export type BookPhase = 'held' | 'out' | 'hover' | 'back';
export const BOOK_ABILITY = 'jchrist.book';

const UP = new Vector3(0, 1, 0);
/** The speed-up never goes past this many doublings. */
const MAX_DOUBLINGS = 6;
const _dir = new Vector3();
const _want = new Vector3();
const _axis = new Vector3();
const _next = new Vector3();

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
  private hoverClock = 0;
  private phaseTime = 0;
  private readonly world = createHit();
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

  throw(origin: Vector3, direction: Vector3): void {
    this.phase = 'out';
    this.phaseTime = this.flightTime = 0;
    this.scale = 1;
    this.spinAngle = 0;
    this.touched.length = 0;
    this.position.copy(origin);
    this.previous.copy(origin);
    this.velocity.copy(direction).normalize().multiplyScalar(this.tuning.bookSpeed);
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
    this.spinRate = (hovering ? this.tuning.bookHoverSpin : this.tuning.bookSpin) * Math.PI * 2;
    this.spinAngle += this.spinRate * dt;

    this.combat.forEachInRadius(
      this.position, this.tuning.bookRadius * this.scale * (hovering ? this.tuning.bookHoverRadius : 1),
      ownerId, this.touch,
    );
    if (this.phase === 'back' &&
      distanceToSegment(this.catchPoint, this.previous, this.position) <= this.tuning.bookCatchRadius) {
      this.phase = 'held';
      this.scale = 1;
      return true;
    }
    return false;
  }

  private fly(dt: number): void {
    const t = this.tuning;
    this.velocity.applyAxisAngle(UP, MathUtils.degToRad(t.bookCurve) * dt);
    this.velocity.setLength(t.bookSpeed);
    this.scale = moveToward(this.scale, t.bookMaxScale, (t.bookMaxScale - 1) / Math.max(t.bookGrowTime, 0.01) * dt);

    const length = t.bookSpeed * dt;
    _dir.copy(this.velocity).normalize();
    const radius = t.bookRadius * this.scale;
    if (this.physics.castSphere(this.position, radius, _dir, length, SOLIDS, this.world)) {
      if (this.world.collider !== null) this.combat.damageCover(this.world.collider, t.bookDamage);
      this.position.addScaledVector(_dir, Math.max(0, this.world.distance));
      this.endOut();
    } else {
      this.position.add(_next.copy(this.velocity).multiplyScalar(dt));
      if (this.phaseTime >= t.bookOutTime) this.endOut();
    }
  }

  /** Steers toward the catch point in an arc, ignoring the world. */
  private returnHome(dt: number): void {
    const t = this.tuning;
    const late = Math.min(MAX_DOUBLINGS, Math.max(0, this.phaseTime - t.bookReturnTime));
    const boost = 2 ** late;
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
    this.velocity.copy(_dir).multiplyScalar(t.bookReturnSpeed * boost);
    this.position.addScaledVector(this.velocity, dt);

    const target = 1 + (t.bookMaxScale - 1) *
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
    this.phaseTime = this.hoverClock = 0;
    this.velocity.set(0, 0, 0);
    this.touched.length = 0;
  }

  private hover(dt: number): void {
    const t = this.tuning;
    if (!this.keep) {
      this.toBack();
      return;
    }
    this.scale = moveToward(this.scale, t.bookMaxScale, (t.bookMaxScale - 1) / Math.max(t.bookGrowTime, 0.01) * dt);
    this.hoverClock += dt;
    if (this.hoverClock >= t.bookHoverRehit) {
      this.hoverClock = 0;
      this.touched.length = 0; // it can hit everyone in reach again
    }
  }

  private toBack(): void {
    this.phase = 'back';
    this.phaseTime = 0;
    this.touched.length = 0; // a second pass: each combatant can be hit once more
  }

  private strike(c: Combatant): void {
    if (this.touched.includes(c)) return;
    this.touched.push(c);
    const t = this.tuning;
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
