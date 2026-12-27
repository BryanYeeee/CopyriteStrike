// F's own swings while J leads. They keep the sword's pace, not J's: a heavy sword stays heavy.
import { contactAt, lengthOf, type Stroke } from './strokes';

const EPS = 1e-9;

export class Swings {
  stroke: Stroke | null = null;
  /** Set for the one step in which the swing begins, and in which it lands. */
  cue = false;
  contact = false;
  /** The running swing's place in its table. */
  index = 0;
  private time = 0;
  private next = 0;

  get busy(): boolean { return !!this.stroke; }

  /** How long the next swing takes to land. */
  toLand(table: readonly Stroke[]): number { return contactAt(table[this.next % table.length]!); }

  /** Drops what is left of a swing that has already landed. */
  cutRecovery(): void {
    if (this.stroke && this.time >= contactAt(this.stroke) - EPS) this.stroke = null;
  }

  /** `answerAt`: when the first swing should land, if the sword is quick enough. */
  begin(table: readonly Stroke[], answerAt: number): void {
    this.index = this.next % table.length;
    this.stroke = table[this.index]!;
    this.next = this.index + 1;
    this.time = Math.min(0, contactAt(this.stroke) - answerAt);
    this.cued = false;
  }
  private cued = false;

  /** `dt` is already scaled by the attack speed. */
  advance(dt: number): void {
    this.cue = this.contact = false;
    if (!this.stroke) return;
    const before = this.time;
    this.time += dt;
    if (!this.cued && this.time > 0) this.cued = this.cue = true;
    const at = contactAt(this.stroke) - EPS;
    this.contact = before < at && this.time >= at;
  }

  /** Call after acting on `contact`. */
  settle(): void {
    if (this.stroke && this.time >= lengthOf(this.stroke) - EPS) this.stroke = null;
  }

  /** A new sword starts its combo from the first stroke. */
  restart(): void {
    this.stroke = null;
    this.cue = this.contact = false;
    this.next = 0;
  }
}
