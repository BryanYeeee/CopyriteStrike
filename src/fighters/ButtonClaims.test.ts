import { describe, expect, it } from 'vitest';
import { DEFAULT_BINDINGS } from '../input/bindings';
import { InputState } from '../input/InputState';
import { ButtonClaims } from './ButtonClaims';

function setup() {
  const input = new InputState(DEFAULT_BINDINGS);
  const claims = new ButtonClaims();
  const tick = () => claims.begin(input.sample(0, 0, 1 / 60));
  return { input, claims, tick };
}

describe('button claims', () => {
  it('hides a claimed press from later readers until it is released', () => {
    const { input, claims, tick } = setup();
    input.press('Mouse0');
    tick();
    expect(claims.get('primary').pressed).toBe(true);
    claims.claim('primary');
    expect(claims.get('primary').pressed).toBe(false);
    expect(claims.get('primary').held).toBe(false);
    tick();
    expect(claims.get('primary').held).toBe(false);
    input.release('Mouse0');
    tick();
    expect(claims.get('primary').released).toBe(false);
    tick();
    input.press('Mouse0');
    tick();
    expect(claims.get('primary').pressed).toBe(true);
  });

  it('lets a new press through, even one that follows the release within a tick', () => {
    const { input, claims, tick } = setup();
    input.press('Mouse0');
    tick();
    claims.claim('primary');
    input.release('Mouse0');
    input.press('Mouse0');
    tick();
    expect(claims.get('primary').pressed).toBe(true);
  });

  it('leaves other slots alone', () => {
    const { input, claims, tick } = setup();
    input.press('Mouse0');
    input.press('Mouse2');
    tick();
    claims.claim('primary');
    expect(claims.get('secondary').held).toBe(true);
  });
});
