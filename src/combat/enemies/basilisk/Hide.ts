// The body as a solid thing: it blocks the way, shoves aside whoever it runs into and carries
// whoever stands on it. The coils lie still while the body pours through them, so its colliders
// belong to the path and are only laid ahead and lifted behind. Sim only.
import { Vector3 } from 'three';
import type { PhysicsWorld } from '../../../physics/PhysicsWorld';
import { SolidTube } from '../../../physics/SolidTube';
import { clamp } from '../../../core/math';
import type { Combatant } from '../../types';
import { LENGTH } from './anatomy';
import type { Spine } from './Spine';

/** One link of colliders (m), and enough of them for a body. */
const LINK = 6;
const LINKS = Math.ceil(LENGTH / LINK) + 3;
/** Links start this far behind the head, which has its own way with people. */
const NAPE = 9;
/** Slightly inside the scales. */
const SKIN = 0.95;
/** Deeper in than this (m) it gives up being solid and pushes them out, this fast (m/s). */
const SUNK = 0.5, SHOVE = 32;
const _a = new Vector3(), _b = new Vector3(), _p = new Vector3(), _out = new Vector3(), _way = new Vector3();

export class Hide {
  private readonly tube: SolidTube;
  private readonly held = new Float64Array(LINKS).fill(-1);
  private readonly size = new Float32Array(LINKS);
  private readonly tall = new Float32Array(LINKS);
  private sunk = false;

  constructor(physics: PhysicsWorld, private readonly spine: Spine) {
    this.tube = new SolidTube(physics, LINKS);
  }

  clear(): void {
    for (let i = 0; i < LINKS; i++) this.drop(i);
    this.tube.refresh();
  }

  private drop(i: number): void {
    this.tube.lift(i);
    this.tube.ghost(i, false);
    this.held[i] = -1;
  }

  /** Lays the links the body lies along now. `end` is where it stops (m behind the head). */
  lay(end = LENGTH): void {
    const { travelled } = this.spine.now;
    const first = Math.ceil((travelled - end) / LINK), last = Math.floor((travelled - NAPE) / LINK) - 1;
    for (let i = 0; i < LINKS; i++) {
      const s = this.held[i]!;
      if (s >= 0 && (s < first || s > last)) this.drop(i);
    }
    for (let s = first; s <= last; s++) {
      const i = s % LINKS, back = travelled - (s + 0.5) * LINK;
      const radius = this.spine.radius(back) * SKIN;
      this.spine.at(back, _p);
      if (_p.y < -radius) continue;
      if (this.held[i] === s && Math.abs(this.size[i]! - radius) < 0.06 && Math.abs(this.tall[i]! - _p.y) < 0.05
        && back < LENGTH - 80) continue;
      this.held[i] = s;
      this.size[i] = radius;
      this.tall[i] = _p.y;
      this.spine.at(back + LINK / 2, _a);
      this.spine.at(back - LINK / 2, _b);
      this.tube.lay(i, _a, _b, radius);
    }
  }

  /** Shoves `who` clear or carries them along; `move` shifts them, stopping at walls. */
  touch(dt: number, who: Combatant, speed: number, end: number, move: (delta: Vector3) => void): void {
    const back = this.nearest(who, end);
    const radius = this.spine.radius(back) * SKIN;
    const depth = radius + who.radius - this.apart(who, back);
    const link = Math.floor((this.spine.now.travelled - back) / LINK);
    // Coming down on top of them: it must never press them into the sand.
    const under = _out.y < -0.35;
    this.sunk = back < end && depth > (under ? -0.25 : this.sunk ? 0.12 : SUNK);
    for (let i = 0; i < LINKS; i++) this.tube.ghost(i, this.sunk && Math.abs(this.held[i]! - link) <= 2);
    this.tube.refresh();
    if (this.sunk) {
      if (_out.y < 0) _out.y = 0;
      if (_out.lengthSq() < 0.01) this.spine.heading(back, _out).set(-_out.z, 0, _out.x);
      _out.normalize().multiplyScalar(under ? SHOVE * dt * 0.6 : Math.min(depth, SHOVE * dt));
      // The arena floor is at 0.
      _out.y = Math.max(_out.y, -who.position.y);
      move(_out);
    } else if (depth > -0.5 && _out.y > 0.5 && who.grounded && back < end) {
      move(this.spine.heading(back, _way).multiplyScalar(speed * dt));
    }
  }

  /** How far the capsule's axis is from the spine there; `_out` points the way out. */
  private apart(who: Combatant, back: number): number {
    const { position: p, radius, height } = who;
    this.spine.at(back, _p);
    _out.set(p.x - _p.x, clamp(_p.y, p.y + radius, p.y + height - radius) - _p.y, p.z - _p.z);
    const distance = _out.length();
    if (distance > 1e-4) _out.divideScalar(distance);
    return distance;
  }

  private nearest(who: Combatant, end: number): number {
    let best = NAPE, least = Infinity;
    const look = (back: number): void => {
      const gap = this.apart(who, back) - this.spine.radius(back);
      if (gap >= least) return;
      least = gap;
      best = back;
    };
    for (let back = NAPE; back <= end; back += 5) look(back);
    const about = best;
    for (let step = -4; step <= 4; step++) if (step) look(clamp(about + step, NAPE, Math.max(NAPE, end)));
    return best;
  }
}
