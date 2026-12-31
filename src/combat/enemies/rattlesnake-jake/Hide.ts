// The body as a solid thing: it blocks the way, shoves aside whoever it runs into, and carries
// whoever stands on it wherever that part of him goes. Sim only.
import { MathUtils, Vector3 } from 'three';
import { clamp } from '../../../core/math';
import type { PhysicsWorld } from '../../../physics/PhysicsWorld';
import { SolidTube } from '../../../physics/SolidTube';
import type { Combatant } from '../../types';
import { FLAT, LENGTH, ROUND } from './anatomy';
import type { Spine } from './Spine';

/** One link of colliders (m), and enough of them for a body. */
const LINK = 6;
const LINKS = Math.ceil(LENGTH / LINK) + 3;
/** The links lie this far inside his hide; a plate at the hide itself takes the player's weight. */
const SKIN = 0.95;
/** The plate reaches this far each way (m), and is there from this far off (m). */
const PLATE = 1.1, NEAR = 5;
/** Links start this far behind the head, which has its own way with people. */
const NAPE = 9;
/** Links this near the player keep up with every ripple (m); the rest take turns, one in so many ticks. */
const NEARBY = 42, TURNS = 6;
/** Deeper in than this (m) it gives up being solid and pushes them out, this fast (m/s). */
const SUNK = 0.55, SHOVE = 32;
/** Riders are eased back toward the middle of his back at this share of the way a second. */
const CENTRE = 1.5;
/** Another coil has to be this much nearer to take a rider over (m). */
const HOLD = 1.6;
const UP = new Vector3(0, 1, 0);
const _a = new Vector3(), _b = new Vector3(), _p = new Vector3(), _way = new Vector3();
const _side = new Vector3(), _up = new Vector3(), _out = new Vector3(), _gap = new Vector3();

export class Hide {
  /** The player is standing on him. */
  ridden = false;
  private readonly tube: SolidTube;
  private readonly close = new Uint8Array(LINKS);
  private readonly held = new Float64Array(LINKS).fill(-1);
  private sunk = false;
  /** Which part of him they were standing on (m behind the head). */
  private seat = 0;
  private turn = 0;
  /** How far off the middle of his back they are, to his left (m). */
  private aside = 0;

  constructor(physics: PhysicsWorld, private readonly spine: Spine) {
    this.tube = new SolidTube(physics, LINKS);
  }

  clear(): void {
    for (let i = 0; i < LINKS; i++) this.drop(i);
    this.tube.plate(null, UP, UP, 0);
    this.tube.refresh();
    this.ridden = this.sunk = false;
  }

  private drop(i: number): void {
    this.tube.lift(i);
    this.tube.ghost(i, false);
    this.held[i] = -1;
  }

  /** Lays the links the body lies along now. `end` is where it stops (m behind the head). */
  lay(who: Combatant, end = LENGTH): void {
    const { spine, held } = this, { travelled } = spine.now, { position } = who;
    const first = Math.ceil((travelled - end) / LINK), last = Math.floor((travelled - NAPE) / LINK) - 1;
    this.turn = (this.turn + 1) % TURNS;
    for (let i = 0; i < LINKS; i++) {
      const s = held[i]!;
      if (s >= 0 && (s < first || s > last)) this.drop(i);
    }
    for (let s = first; s <= last; s++) {
      const i = s % LINKS, back = travelled - (s + 0.5) * LINK;
      spine.at(back, _p);
      const radius = spine.radius(back) * SKIN;
      if (_p.y < -radius) continue;
      const near = Math.abs(_p.x - position.x) + Math.abs(_p.z - position.z) < NEARBY;
      this.close[i] = Number(near);
      if (held[i] === s && !near && s % TURNS !== this.turn) continue;
      held[i] = s;
      spine.at(back + LINK / 2, _a);
      spine.at(back - LINK / 2, _b);
      this.tube.lay(i, _a, _b, radius * FLAT, radius * ROUND);
    }
  }

  /** Shoves `who` clear or carries them along; `move` shifts them, stopping at walls. */
  touch(dt: number, who: Combatant, end: number, move: (delta: Vector3) => void): void {
    const { spine } = this;
    const back = this.nearest(who, end), depth = who.radius - this.apart(who, back), riding = this.ridden;
    const link = Math.floor((spine.now.travelled - back) / LINK);
    // Coming down on top of them: he must never press them into the sand.
    const under = _out.y < -0.35, over = _out.y > 0.55;
    this.sunk = back < end && depth > (under ? -0.25 : this.sunk ? 0.12 : over ? 1.1 : SUNK);
    // A rider stands on the plate, and no other coil sliding by can shoulder them off it.
    for (let i = 0; i < LINKS; i++) this.tube.ghost(i, (this.sunk && Math.abs(this.held[i]! - link) <= 2) || (riding && this.close[i] === 1));
    this.ridden = !this.sunk && over && depth > -0.6 && (who.grounded || who.velocity.y < 0) && back < end;
    this.seat = back;
    if (this.sunk) {
      if (_out.y < 0) _out.y = 0;
      if (_out.lengthSq() < 0.01) this.spine.heading(back, _out).set(-_out.z, 0, _out.x);
      _out.normalize().multiplyScalar(under ? SHOVE * dt * 0.6 : Math.min(depth, SHOVE * dt));
      // The arena floor is at 0.
      _out.y = Math.max(_out.y, -who.position.y);
      this.tube.plate(null, UP, UP, 0);
      this.tube.refresh();
      move(_out);
      return;
    }
    this.tube.refresh();
    if (this.ridden) {
      // They go wherever that piece of him went, and settle toward the middle of his back.
      spine.at(back, _a);
      _a.sub(spine.at(back, _b, spine.before));
      const slope = MathUtils.smoothstep(Math.abs(this.aside), FLAT * 0.6 * spine.radius(back), spine.radius(back));
      _a.addScaledVector(_side, -this.aside * CENTRE * (0.25 + 1.5 * slope) * dt);
      // The plate would be in the way of its own rise.
      this.tube.plate(null, UP, UP, 0);
      this.tube.refresh();
      move(_a);
    }
    this.support(who, back, end);
    this.tube.refresh();
  }

  /** Puts the plate under them, against his hide. */
  private support(who: Combatant, back: number, end: number): void {
    const gap = this.apart(who, back);
    if (gap - who.radius > NEAR || back >= end || _out.y < 0.1) {
      this.tube.plate(null, UP, UP, 0);
      return;
    }
    _a.set(who.position.x, clamp(_p.y, who.position.y + who.radius, who.position.y + who.height - who.radius), who.position.z);
    this.tube.plate(_a.addScaledVector(_out, -gap), _out, _way, PLATE);
  }

  /** How far the middle of the capsule is from his hide there, less than 0 inside; `_out` points the way out. */
  private apart(who: Combatant, back: number): number {
    const { spine } = this, { position: p, radius, height } = who;
    spine.at(back, _p);
    spine.heading(back, _way);
    _side.crossVectors(UP, _way).normalize();
    _up.crossVectors(_way, _side);
    _gap.set(p.x - _p.x, clamp(_p.y, p.y + radius, p.y + height - radius) - _p.y, p.z - _p.z);
    const size = spine.radius(back), flat = size * FLAT;
    const x = this.aside = _gap.dot(_side), y = _gap.dot(_up);
    const dx = Math.abs(x) - flat, dy = Math.abs(y) - flat;
    // Out by the nearest side; round a corner, straight away from it.
    const ox = dx > 0 && (dy > 0 || dx > dy) ? Math.sign(x) * dx : 0;
    const oy = dy > 0 && (dx > 0 || dy >= dx) ? Math.sign(y) * dy : 0;
    if (ox || oy) _out.copy(_side).multiplyScalar(ox).addScaledVector(_up, oy).normalize();
    else _out.copy(_up).multiplyScalar(Math.sign(y) || 1);
    return Math.hypot(Math.max(0, dx), Math.max(0, dy)) + Math.min(0, Math.max(dx, dy)) - size * ROUND;
  }

  private nearest(who: Combatant, end: number): number {
    const { spine } = this, { position: p } = who, middle = p.y + who.height / 2;
    let best = NAPE, least = Infinity;
    const look = (back: number): void => {
      spine.at(back, _p);
      const gap = Math.hypot(_p.x - p.x, _p.y - middle, _p.z - p.z) - spine.radius(back);
      if (gap >= least) return;
      least = gap;
      best = back;
    };
    // Whoever is riding stays with that part of him unless they are inside another.
    if (this.ridden) {
      look(clamp(this.seat, NAPE, Math.max(NAPE, end)));
      least -= HOLD;
    }
    for (let back = NAPE; back <= end; back += 5) look(back);
    const about = best;
    if (this.ridden && about === this.seat) least = Infinity;
    for (let step = -16; step <= 16; step++) if (step) look(clamp(about + step / 4, NAPE, Math.max(NAPE, end)));
    return best;
  }
}
