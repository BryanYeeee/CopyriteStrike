// One beat: the leader's stroke, and the partner's answer half a beat later (§7.1).
// Pure sim time. A faster attack speed scales the `dt` passed in, so the two still alternate.
import { contactAt, lengthOf, type Stroke } from './strokes';

const EPS = 1e-9;
/** Seconds of the partner's own windup, shown before their contact. */
export const ANSWER_WINDUP = 0.12;
const SLOTS = 6;

export interface Answer {
  live: boolean;
  /** Time to contact. */
  left: number;
  /** Who answers holds through a swap: true for J. */
  byJ: boolean;
  big: boolean;
  /** The stroke it answers, to pick from F's table. */
  index: number;
  /** Set for the one step in which it happens. */
  cue: boolean;
  contact: boolean;
  cued: boolean;
}

export class Beat {
  stroke: Stroke | null = null;
  /** The running stroke's place in its table. */
  index = 0;
  /** Beats since the run-up began. */
  count = 0;
  /** Set for the one step in which the leader's stroke lands. */
  contact = false;
  readonly answers: readonly Answer[] = Array.from({ length: SLOTS }, () => ({
    live: false, left: 0, byJ: false, big: false, index: 0, cue: false, contact: false, cued: false,
  }));
  private time = 0;
  private next = 0;
  private idle = 0;

  get pending(): boolean {
    return !!this.stroke && this.time < contactAt(this.stroke) - EPS;
  }

  /** Time until the leader's stroke lands. */
  get toContact(): number {
    return this.stroke ? Math.max(0, contactAt(this.stroke) - this.time) : 0;
  }

  get busy(): boolean {
    return !!this.stroke || this.answers.some((a) => a.live);
  }

  /** `gap` above 0 splits an ordinary answer into two, that far apart round the usual moment. */
  begin(table: readonly Stroke[], delay: number, bigEvery: number, answerByJ: boolean, gap = 0): void {
    this.index = this.next % table.length;
    this.next = this.index + 1;
    const s = this.stroke = table[this.index]!;
    this.time = this.idle = 0;
    this.count++;
    const big = bigEvery > 0 && this.count % bigEvery === 0;
    const at = contactAt(s) + delay * lengthOf(s);
    if (big || gap <= 0) {
      this.answer(at, answerByJ, big);
      return;
    }
    this.answer(at - gap / 2, answerByJ, false);
    this.answer(at + gap / 2, answerByJ, false);
  }

  private answer(left: number, byJ: boolean, big: boolean): void {
    const answer = this.answers.find((a) => !a.live);
    if (!answer) return;
    answer.live = true;
    answer.cued = answer.cue = answer.contact = false;
    answer.left = left;
    answer.byJ = byJ;
    answer.index = this.index;
    answer.big = big;
  }

  /** `dt` is already scaled by the attack speed; `comboGap` is in the same time. */
  advance(dt: number, comboGap: number): void {
    this.contact = false;
    if (this.stroke) {
      const before = this.time;
      this.time += dt;
      const at = contactAt(this.stroke) - EPS;
      this.contact = before < at && this.time >= at;
      if (this.time >= lengthOf(this.stroke) - EPS) this.stroke = null;
    } else if (this.count) {
      this.idle += dt;
      if (this.idle > comboGap) this.restart();
    }
    for (const a of this.answers) {
      a.cue = a.contact = false;
      if (!a.live) continue;
      a.left -= dt;
      if (!a.cued && a.left <= ANSWER_WINDUP + EPS) a.cued = a.cue = true;
      if (a.left > EPS) continue;
      a.contact = true;
      a.live = false;
    }
  }

  /** Drops what is left of a stroke that has already landed. */
  cutRecovery(): void {
    if (!this.pending) this.stroke = null;
  }

  /** Drops the stroke even if it hasn't landed. */
  cut(): void { this.stroke = null; }

  /** The next stroke is the table's first, with the full run-up to a big attack. */
  restart(): void {
    this.count = this.next = 0;
    this.idle = 0;
  }

  cancel(): void {
    this.stroke = null;
    this.contact = false;
    for (const a of this.answers) a.live = a.cue = a.contact = false;
    this.restart();
  }
}
