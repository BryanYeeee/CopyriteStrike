import { describe, expect, it } from 'vitest';
import { dangerFill, percentColor, percentDigits } from './percent';

describe('danger bar fill', () => {
  it('is empty at zero and full at the danger point', () => {
    expect(dangerFill(0, 150)).toBe(0);
    expect(dangerFill(75, 150)).toBe(0.5);
    expect(dangerFill(150, 150)).toBe(1);
  });

  it('clamps past the danger point and below zero', () => {
    expect(dangerFill(400, 150)).toBe(1);
    expect(dangerFill(-10, 150)).toBe(0);
  });
});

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
  it('shows the whole number only', () => {
    expect(percentDigits(0)).toBe('0');
    expect(percentDigits(12.7)).toBe('12');
    expect(percentDigits(99.96)).toBe('100');
  });
});
