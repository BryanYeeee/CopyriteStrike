import { describe, expect, it } from 'vitest';
import { percentColor, percentDigits } from './percent';

describe('percent colour', () => {
  it('runs white, yellow, orange, red, dark red', () => {
    expect(percentColor(0)).toBe('rgb(255, 255, 255)');
    expect(percentColor(50)).toBe('rgb(255, 228, 64)');
    expect(percentColor(100)).toBe('rgb(255, 146, 28)');
    expect(percentColor(150)).toBe('rgb(240, 48, 40)');
    expect(percentColor(200)).toBe('rgb(168, 12, 32)');
    expect(percentColor(999)).toBe(percentColor(200));
  });

  it('blends between stops', () => {
    expect(percentColor(25)).toBe('rgb(255, 242, 160)');
  });
});

describe('percent digits', () => {
  it('splits the whole number from the tenth', () => {
    expect(percentDigits(0)).toEqual(['0', '.0%']);
    expect(percentDigits(12.34)).toEqual(['12', '.3%']);
    expect(percentDigits(99.96)).toEqual(['100', '.0%']);
  });
});
