// The way F has flown, and where along it anyone is (docs/characters/f-and-j.md §13). Pure. F is at
// its head and J a fixed distance back, so the two can't drift apart.
import { Vector3 } from 'three';

/** Points this far apart are kept (m): together, more than the longest gap. */
const SPACING = 0.2;
const KEPT = 64;

export class LaunchPath {
  /** F's middle. */
  readonly head = new Vector3();
  /** He no longer goes dead straight. */
  bent = false;
  /** How far he has flown. */
  length = 0;
  private readonly origin = new Vector3();
  /** Where J's middle was: `gap` before the origin. */
  private readonly behind = new Vector3();
  private gap = 1;
  private readonly points = Array.from({ length: KEPT }, () => new Vector3());
  private readonly marks = new Float64Array(KEPT);
  private count = 0;

  start(origin: Readonly<Vector3>, behind: Readonly<Vector3>, gap: number): void {
    this.origin.copy(origin);
    this.head.copy(origin);
    this.behind.copy(behind);
    this.gap = gap;
    this.length = this.count = 0;
    this.bent = false;
    this.keep();
  }

  /** F moves on, to `to`. */
  advance(to: Readonly<Vector3>): void {
    this.length += this.head.distanceTo(to);
    this.head.copy(to);
    if (this.length - this.marks[(this.count - 1) % KEPT]! >= SPACING) this.keep();
  }

  private keep(): void {
    const i = this.count++ % KEPT;
    this.points[i]!.copy(this.head);
    this.marks[i] = this.length;
  }

  /** The spot `s` metres along. Below 0 it runs from where J stood. */
  at(s: number, out: Vector3): Vector3 {
    if (s <= 0) return out.lerpVectors(this.origin, this.behind, Math.min(1, -s / this.gap));
    if (s >= this.length) return out.copy(this.head);
    let ahead: Readonly<Vector3> = this.head, mark = this.length;
    for (let n = this.count - 1; n >= Math.max(0, this.count - KEPT); n--) {
      const point = this.points[n % KEPT]!, from = this.marks[n % KEPT]!;
      if (from <= s) return out.lerpVectors(point, ahead, mark > from ? (s - from) / (mark - from) : 0);
      ahead = point;
      mark = from;
    }
    return out.copy(ahead);
  }
}
