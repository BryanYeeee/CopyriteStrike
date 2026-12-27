import { describe, expect, it } from 'vitest';
import { Beat } from './beat';
import { contactAt, F_STROKES, J_STROKES, lengthOf } from './strokes';

const DT = 1 / 60;
const NIGHT = F_STROKES.night;

/** Holds the button for `beats` beats and lists when each side lands. */
function hold(rate: number, beats: number, delay = 0.5, every = 5) {
  const beat = new Beat();
  const lead: number[] = [], answers: { at: number; big: boolean }[] = [], begun: number[] = [], order: number[] = [];
  for (let tick = 0; tick < 2000 && (begun.length < beats || beat.busy); tick++) {
    if (!beat.stroke && begun.length < beats) {
      beat.begin(NIGHT, delay, every, true);
      begun.push(tick);
      order.push(beat.index);
    }
    beat.advance(DT * rate, 0.8);
    if (beat.contact) lead.push(tick);
    for (const a of beat.answers) if (a.contact) answers.push({ at: tick, big: a.big });
  }
  return { lead, answers, begun, order };
}

describe('the beat', () => {
  it('keeps the spec’s six night strokes, only the last a launcher', () => {
    expect(NIGHT.map((s) => s.damage)).toEqual([2, 2, 2.5, 2, 3, 5]);
    expect(NIGHT.map((s) => Number(lengthOf(s).toFixed(2)))).toEqual([0.24, 0.22, 0.29, 0.23, 0.27, 0.44]);
    expect(NIGHT.filter((s) => s.base > 1)).toEqual([NIGHT[5]]);
  });

  for (const rate of [0.5, 1, 1.6]) {
    it(`alternates leader and partner at ${rate}× speed, the delay after each contact`, () => {
      const { lead, answers, begun, order } = hold(rate, 12);
      expect(order).toEqual([0, 1, 2, 3, 4, 5, 0, 1, 2, 3, 4, 5]);
      expect(lead).toHaveLength(12);
      expect(answers).toHaveLength(12);
      lead.forEach((at, i) => {
        const s = NIGHT[i % 6]!;
        expect(Math.abs((at - begun[i]!) * DT * rate - contactAt(s))).toBeLessThan(DT * rate * 1.01);
        expect(Math.abs((answers[i]!.at - at) * DT * rate - 0.5 * lengthOf(s))).toBeLessThan(DT * rate * 1.01);
        if (i) expect(answers[i - 1]!.at).toBeLessThan(at);
      });
    });
  }

  it('splits an answer in two round the usual moment, but never a big one', () => {
    const at = (every: number) => {
      const beat = new Beat();
      const landed: number[] = [];
      beat.begin(F_STROKES.demon, 0.5, every, true, 0.2);
      for (let t = DT; beat.busy; t += DT) {
        beat.advance(DT, 0.8);
        for (const a of beat.answers) if (a.contact) landed.push(t);
      }
      return landed;
    };
    const [a, b] = at(0);
    expect(Math.abs(a! - 0.92)).toBeLessThan(DT * 1.01);
    expect(Math.abs(b! - 1.12)).toBeLessThan(DT * 1.01);
    expect(at(1)).toHaveLength(1);
  });

  it('makes the answer to every nth beat the big one', () => {
    expect(hold(1, 11).answers.flatMap((a, i) => a.big ? [i + 1] : [])).toEqual([5, 10]);
    expect(hold(1, 7, 0.5, 3).answers.flatMap((a, i) => a.big ? [i + 1] : [])).toEqual([3, 6]);
  });

  it('keeps the count through a short pause and drops it after comboGap', () => {
    for (const [pause, count] of [[0.6, 2], [0.9, 1]] as const) {
      const beat = new Beat();
      beat.begin(NIGHT, 0.5, 5, true);
      while (beat.stroke) beat.advance(DT, 0.8);
      for (let t = 0; t < pause; t += DT) beat.advance(DT, 0.8);
      beat.begin(NIGHT, 0.5, 5, true);
      expect(beat.count).toBe(count);
      expect(beat.index).toBe(count - 1);
    }
  });

  it('cuts only a recovery, and a cancel drops the answer too', () => {
    const beat = new Beat();
    beat.begin(J_STROKES, 0.5, 5, false);
    beat.advance(DT, 0.8);
    beat.cutRecovery();
    expect(beat.pending).toBe(true);
    while (beat.pending) beat.advance(DT, 0.8);
    beat.cutRecovery();
    expect(beat.stroke).toBeNull();
    expect(beat.busy).toBe(true);
    beat.cancel();
    expect(beat.busy).toBe(false);
  });
});
