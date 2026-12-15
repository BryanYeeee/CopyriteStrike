import { describe, expect, it } from 'vitest';
import { meterLaps, percentColor, percentDigits } from './percent';

describe('meter laps', () => {
  it('fills once per lap', () => {
    expect(meterLaps(0, 100)).toEqual({ laps: 0, fill: 0 });
    expect(meterLaps(99, 100)).toEqual({ laps: 0, fill: 0.99 });
    expect(meterLaps(250, 100)).toEqual({ laps: 2, fill: 0.5 });
  });

  it('starts the next lap exactly on the edge', () => {
    expect(meterLaps(100, 100)).toEqual({ laps: 1, fill: 0 });
    expect(meterLaps(99.96, 100)).toEqual({ laps: 1, fill: 0 });
    expect(meterLaps(300, 150)).toEqual({ laps: 2, fill: 0 });
  });

  it('is empty below zero', () => {
    expect(meterLaps(-10, 100)).toEqual({ laps: 0, fill: 0 });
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
