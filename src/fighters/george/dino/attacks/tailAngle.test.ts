import { describe, expect, it } from 'vitest';
import { inSweptSector, tailAngle } from './tailAngle';

const ARC = (240 * Math.PI) / 180;

describe('tailAngle', () => {
  it('sweeps tail L from his right to his left, and tail R back', () => {
    expect(tailAngle('tailL', 0, ARC)).toBeCloseTo(-ARC / 2);
    expect(tailAngle('tailL', 1, ARC)).toBeCloseTo(ARC / 2);
    expect(tailAngle('tailL', 0.5, ARC)).toBeCloseTo(0);
    expect(tailAngle('tailR', 0, ARC)).toBeCloseTo(ARC / 2);
    expect(tailAngle('tailR', 1, ARC)).toBeCloseTo(-ARC / 2);
  });

  it('clamps progress and has no tail on a chomp', () => {
    expect(tailAngle('tailL', 2, ARC)).toBeCloseTo(ARC / 2);
    expect(tailAngle('chomp', 0.5, ARC)).toBe(0);
  });
});

describe('inSweptSector', () => {
  it('is true between the two angles, either way round', () => {
    expect(inSweptSector(0.2, -0.5, 0.5)).toBe(true);
    expect(inSweptSector(0.2, 0.5, -0.5)).toBe(true);
    expect(inSweptSector(0.8, -0.5, 0.5)).toBe(false);
  });
});
