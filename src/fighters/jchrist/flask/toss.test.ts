import { expect, it } from 'vitest';
import { CATCH_AT, CLAP_AT, RELEASE_AT, tossHeight, tossTurn } from './BottleToss';

it('rests in the hand, peaks about 2 m above it, and is back at the catch', () => {
  expect(tossHeight(0)).toBe(0);
  expect(tossHeight(RELEASE_AT)).toBe(0);
  expect(tossHeight(CATCH_AT)).toBe(0);
  const mid = (RELEASE_AT + CATCH_AT) / 2;
  expect(tossHeight(mid)).toBeGreaterThan(1.8);
  expect(tossHeight(CLAP_AT)).toBeGreaterThan(1.5); // the bottle is up there while he claps
  expect(tossHeight(CLAP_AT)).toBeLessThanOrEqual(tossHeight(mid));
});

it('tumbles end over end twice between the flick and the catch', () => {
  expect(tossTurn(RELEASE_AT)).toBe(0);
  expect(tossTurn(CATCH_AT)).toBeCloseTo(Math.PI * 4);
});
