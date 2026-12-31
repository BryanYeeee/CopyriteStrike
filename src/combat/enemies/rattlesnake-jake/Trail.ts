// The path the head has taken, which the rest of the body follows exactly: a snake's body never
// slips sideways, so its coils stay put while it pours through them. Sim only.
import type { Vector3 } from 'three';
import { BODY, FOOTPRINT, LENGTH } from './anatomy';

const STEP = 1;
const SIZE = 1024;
const MASK = SIZE - 1;
/** Where a new one's head starts, so there is a whole body of path behind it. */
const START = Math.ceil(LENGTH) + 24;
/** The body can't cross itself nearer the head than this (m). */
const STIFF = 6 * BODY;
/** How steeply it climbs over itself. */
const CLIMB = 0.34;
/** How steeply it hangs between what it rests on and the sand. */
const DROOP = 0.32;
/** Held up by nothing, and by itself (the arch it bursts out of the sand in). */
const NOTHING = -1, ITSELF = Infinity;

export class Trail {
  /** Metres travelled by the head. */
  travelled = START;
  private last = START;
  private readonly x = new Float64Array(SIZE);
  private readonly z = new Float64Array(SIZE);
  /** The belly's height off the sand. */
  private readonly lift = new Float64Array(SIZE);
  /** Which part of the path each point rests on. */
  private readonly rests = new Float64Array(SIZE);
  private hx = 0;
  private hz = 0;
  private hy = 0;
  /** What the last `clearance` was over. */
  private over = NOTHING;

  /** Lays the whole body underground, pointing up out of `(x, z)` along `(dx, dy, dz)`. */
  bury(x: number, z: number, dx: number, dy: number, dz: number, depth: number): void {
    this.travelled = this.last = START;
    for (let k = 0; k <= START; k++) {
      const back = (START - k) * STEP;
      this.x[k] = x - dx * back;
      this.z[k] = z - dz * back;
      this.lift[k] = -depth - dy * back;
      this.rests[k] = ITSELF;
    }
    this.moveHead(x, z, -depth, true);
  }

  moveHead(x: number, z: number, lift: number, arching = false): void {
    let k = this.last & MASK;
    let gap = Math.hypot(x - this.x[k], z - this.z[k], lift - this.lift[k]);
    while (gap >= STEP) {
      const share = STEP / gap, from = k;
      this.last++;
      k = this.last & MASK;
      this.x[k] = this.x[from] + (x - this.x[from]) * share;
      this.z[k] = this.z[from] + (z - this.z[from]) * share;
      this.lift[k] = this.lift[from] + (lift - this.lift[from]) * share;
      this.rests[k] = arching ? ITSELF : this.over;
      gap -= STEP;
    }
    this.hx = x;
    this.hz = z;
    this.hy = lift;
    this.travelled = this.last + gap;
    this.soften();
  }

  /** Rounds off the corners he was jostled into, over the first stretch of his neck. */
  private soften(): void {
    const { x, z, last } = this;
    for (let s = last - 24; s < last - 2; s++) {
      const k = s & MASK, a = (s - 1) & MASK, b = (s + 1) & MASK;
      x[k] = x[k]! + ((x[a]! + x[b]!) / 2 - x[k]!) * 0.3;
      z[k] = z[k]! + ((z[a]! + z[b]!) / 2 - z[k]!) * 0.3;
    }
  }

  /** The path `back` metres behind `from` (m travelled): x and z, with the lift in y. */
  at(back: number, out: Vector3, from = this.travelled): Vector3 {
    const s = Math.max(this.travelled - START, Math.min(this.travelled, from - back));
    const k = Math.floor(s), t = s - k;
    const a = k & MASK;
    if (k >= this.last) {
      const length = this.travelled - this.last || 1;
      const u = (s - this.last) / length;
      return out.set(
        this.x[a] + (this.hx - this.x[a]) * u, this.lift[a] + (this.hy - this.lift[a]) * u, this.z[a] + (this.hz - this.z[a]) * u,
      );
    }
    const b = (k + 1) & MASK;
    return out.set(
      this.x[a] + (this.x[b] - this.x[a]) * t, this.lift[a] + (this.lift[b] - this.lift[a]) * t, this.z[a] + (this.z[b] - this.z[a]) * t,
    );
  }

  /** How high the head has to be to pass over its own body, heading along `(fx, fz)`. */
  clearance(fx: number, fz: number, girth: number): number {
    const wide = 2 * BODY * girth;
    let most = 0;
    this.over = NOTHING;
    for (let s = Math.ceil(this.travelled - FOOTPRINT); s < this.travelled - STIFF; s += 2) {
      const k = s & MASK;
      if (this.lift[k] < -BODY) continue;
      const dx = this.x[k] - this.hx, dz = this.z[k] - this.hz;
      const aside = dx * fz - dz * fx;
      if (Math.abs(aside) >= wide) continue;
      const along = Math.abs(dx * fx + dz * fz);
      const top = this.lift[k] + 0.95 * wide * Math.sqrt(1 - (aside / wide) ** 2);
      const need = top - CLIMB * Math.max(0, along - 0.3 * wide);
      if (need <= most) continue;
      most = need;
      this.over = s;
    }
    // It never goes more than two coils deep, whatever it has got itself into.
    return Math.min(most, 3.8 * BODY * girth);
  }

  /**
   * How much of his own body would be in the way at `(x, z)` by the time the head has gone `ahead`
   * metres to get there: the tail will have moved on by as much. 0 for open sand.
   */
  crowding(x: number, z: number, ahead: number, reach: number): number {
    const near = reach * reach;
    let sum = 0;
    for (let s = Math.ceil(this.travelled + ahead - FOOTPRINT); s < this.travelled - STIFF; s += 5) {
      const k = s & MASK;
      const dx = this.x[k]! - x, dz = this.z[k]! - z;
      if (dx * dx + dz * dz < near) sum += 1 + this.lift[k]! / BODY;
    }
    return sum;
  }

  /**
   * Lets coils down onto the sand once whatever held them up has slid out from under. He is too
   * stiff to step down: what is let down hangs in a slope from what still rests on something.
   */
  settle(dt: number): void {
    const { lift, last } = this;
    const tail = Math.ceil(this.travelled - FOOTPRINT);
    for (let s = tail; s <= last; s++) {
      const k = s & MASK;
      if (lift[k]! <= 0 || this.rests[k]! >= tail) continue;
      const least = Math.max(lift[(s - 1) & MASK]!, s < last ? lift[(s + 1) & MASK]! : this.hy) - DROOP;
      lift[k] = Math.max(0, least, lift[k]! - Math.min(9, 1.5 + 1.2 * lift[k]!) * dt);
    }
    // And no kinks.
    for (let s = tail + 1; s < last; s++) {
      const k = s & MASK;
      if (lift[k]! <= 0 || this.rests[k]! === ITSELF) continue;
      lift[k] = lift[k]! + ((lift[(s - 1) & MASK]! + lift[(s + 1) & MASK]!) / 2 - lift[k]!) * 0.4;
    }
  }
}
