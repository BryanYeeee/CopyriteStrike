import { describe, expect, it } from 'vitest';
import {
  crossBoardShape, createShape, PART_NAMES, type CrossBoardShape,
} from './crossBoardShape';

const flat = (s: CrossBoardShape): number[] =>
  PART_NAMES.flatMap((name) => [...s.parts[name].position, s.parts[name].rotZ, ...s.parts[name].size]);

describe('crossBoardShape', () => {
  it('is a cross at 0: a 1.6 m beam and a 0.9 m bar a third down', () => {
    const s = crossBoardShape(0);
    expect(s.parts.beam.size).toEqual([0.14, 1.6, 0.1]);
    expect(s.parts.barL.size[0] + s.parts.barR.size[0]).toBeCloseTo(0.9);
    expect(s.parts.barL.position[1]).toBeCloseTo(0.8 - 1.6 / 3);
    // The bar's halves meet in the middle.
    expect(s.parts.barL.position[0] + s.parts.barL.size[0] / 2).toBeCloseTo(0);
    expect(s.parts.nose.size[0]).toBe(0);
    expect(s.parts.railL.size[1]).toBe(0);
    expect(s.glow).toBe(0);
  });

  it('the board end is still the cross: same beam, bar across, no caps or rails', () => {
    const s = crossBoardShape(1);
    const { beam, nose, barL, barR, railL } = s.parts;
    expect(beam.size[0]).toBeCloseTo(0.14);
    expect(beam.size[1]).toBeCloseTo(1.6);
    expect(nose.size[1]).toBe(0);
    expect(railL.size[1]).toBe(0);
    expect(barL.rotZ).toBe(0);
    expect(barL.position[0]).toBeLessThan(0);
    expect(barR.position[0]).toBeGreaterThan(0);
    expect(s.glow).toBe(0);
  });

  it('glows most halfway', () => {
    expect(crossBoardShape(0.5).glow).toBeCloseTo(1);
    expect(crossBoardShape(0.25).glow).toBeCloseTo(0.5);
  });

  it('clamps m outside 0..1', () => {
    expect(flat(crossBoardShape(-3))).toEqual(flat(crossBoardShape(0)));
    expect(flat(crossBoardShape(9))).toEqual(flat(crossBoardShape(1)));
  });

  it('is continuous: no part jumps between neighbouring m', () => {
    const a = createShape();
    const b = createShape();
    let worst = 0;
    for (let i = 0; i < 1000; i++) {
      const x = flat(crossBoardShape(i / 1000, a));
      const y = flat(crossBoardShape((i + 1) / 1000, b));
      x.forEach((v, k) => (worst = Math.max(worst, Math.abs(v - y[k]!))));
    }
    // The biggest change is the bars' 90° turn over m: π/2 per unit m.
    expect(worst).toBeLessThan(0.002);
  });
});
