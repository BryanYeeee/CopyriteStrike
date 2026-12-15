import { describe, expect, it } from 'vitest';
import { clockText } from './clockText';

describe('clockText', () => {
  it('reads minutes and seconds', () => {
    expect(clockText(0)).toBe('0:00');
    expect(clockText(7.9)).toBe('0:07');
    expect(clockText(402)).toBe('6:42');
    expect(clockText(6000)).toBe('100:00');
  });

  it('turns over on the second even when the sum of ticks falls short', () => {
    let time = 0;
    for (let i = 0; i < 60; i++) time += 1 / 60;
    expect(clockText(time)).toBe('0:01');
  });
});
