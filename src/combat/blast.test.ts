import { describe, expect, it } from 'vitest';
import { blastDamage } from './blast';

describe('blast damage', () => {
  it('does less the further from the centre', () => {
    expect(blastDamage(0, 5, 9, 0.5)).toBe(9);
    expect(blastDamage(2.5, 5, 9, 0.5)).toBeCloseTo(6.75);
    expect(blastDamage(5, 5, 9, 0.5)).toBe(4.5);
  });
});
