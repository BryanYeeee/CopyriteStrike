// One beat: the leader's stroke, and J's answer half a beat later (§7.1). F's answers are in
// `swings.ts`, because a sword keeps its own pace.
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
  big: boolean;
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
  /** Beats since the last big attack. */
  charge = 0;
  private spent = false;
  /** Set for the one step in which the leader's stroke lands. */
  contact = false;
  readonly answers: readonly Answer[] = Array.from({ length: SLOTS }, () => ({
    live: false, left: 0, big: false, cue: false, contact: false, cued: false,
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

  /** Time until a big attack begins. Infinity: none is coming. */
  get toBig(): number {
    let soonest = Infinity;
    for (const a of this.answers) if (a.live && a.big) soonest = Math.min(soonest, a.left - ANSWER_WINDUP);
    return soonest;
  }

  /** Every `bigEvery`th beat asks for a big attack, or the first after it that `wants` one; the
   * others are only answered if `answered`.
   * `gap` above 0 splits an ordinary answer into two, that far apart round the usual moment. */
  begin(table: readonly Stroke[], delay: number, bigEvery: number, answered: boolean, gap = 0, wants = true): void {
    this.index = this.next % table.length;
    this.next = this.index + 1;
    const s = this.stroke = table[this.index]!;
    this.time = this.idle = 0;
    this.count++;
    this.charge = this.spent ? 1 : this.charge + 1;
    const big = this.spent = wants && bigEvery > 0 && this.charge >= bigEvery;
    if (!answered && !big) return;
    const at = contactAt(s) + delay * lengthOf(s);
    if (big || gap <= 0) {
      this.answer(at, big);
      return;
    }
    this.answer(at - gap / 2, false);
    this.answer(at + gap / 2, false);
  }

  private answer(left: number, big: boolean): void {
    const answer = this.answers.find((a) => !a.live);
    if (!answer) return;
    answer.live = true;
    answer.cued = answer.cue = answer.contact = false;
    answer.left = left;
    answer.big = big;
  }

  /** `dt` is already scaled by the attack speed; `comboGap` is in the same time (Infinity: wait). */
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
    this.count = this.charge = this.next = 0;
    this.spent = false;
    this.idle = 0;
  }

  cancel(): void {
    this.stroke = null;
    this.contact = false;
    for (const a of this.answers) a.live = a.cue = a.contact = false;
    this.restart();
  }
}
