import { describe, expect, it } from 'vitest';
import { SIM_DT } from '../core/constants';
import { ActionBuffer } from './ActionBuffer';
import { DEFAULT_BINDINGS, keyLabel } from './bindings';
import { InputState } from './InputState';
import { resolveTapHold } from './TapHoldResolver';

const THRESHOLD = 0.18;

function setup() {
  const input = new InputState(DEFAULT_BINDINGS);
  const tick = () => input.sample(0, 0, SIM_DT);
  const out = { held: false, confirmed: false, tapped: false };
  const sprint = () => resolveTapHold(input.button('sprintDodge'), THRESHOLD, out);
  return { input, tick, sprint };
}

describe('edge latching', () => {
  it('keeps a press and release across frames that run no tick', () => {
    const { input, tick } = setup();
    input.press('Space'); // frame with 0 ticks
    input.release('Space'); // another frame with 0 ticks
    tick();
    expect(input.button('jump')).toMatchObject({ pressed: true, released: true, held: false });
    tick();
    expect(input.button('jump')).toMatchObject({ pressed: false, released: false });
  });

  it('delivers each edge to one tick at 1 tick per frame', () => {
    const { input, tick } = setup();
    input.press('Space');
    tick();
    expect(input.button('jump')).toMatchObject({ pressed: true, held: true, heldTime: 0 });
    tick();
    expect(input.button('jump')).toMatchObject({ pressed: false, held: true });
    input.release('Space');
    tick();
    expect(input.button('jump')).toMatchObject({ released: true, held: false });
    expect(input.button('jump').heldTime).toBeCloseTo(2 * SIM_DT);
  });

  it('delivers an edge to only the first of 3 ticks in a frame', () => {
    const { input, tick } = setup();
    input.press('Space');
    const seen = [0, 1, 2].map(() => {
      tick();
      return input.button('jump').pressed;
    });
    expect(seen).toEqual([true, false, false]);
  });

  it('treats two keys on one action as a single button', () => {
    const { input, tick } = setup();
    input.press('ControlLeft');
    tick();
    input.press('KeyC');
    input.release('ControlLeft');
    tick();
    expect(input.button('slide')).toMatchObject({ pressed: false, released: false, held: true });
    input.release('KeyC');
    tick();
    expect(input.button('slide')).toMatchObject({ released: true, held: false });
  });

  it('uses Q and E as aliases for primary and secondary abilities', () => {
    const { input, tick } = setup();
    input.press('KeyQ');
    tick();
    expect(input.button('ability.primary')).toMatchObject({ pressed: true, held: true });
    input.press('Mouse0');
    input.release('KeyQ');
    tick();
    expect(input.button('ability.primary')).toMatchObject({ pressed: false, released: false, held: true });
    input.release('Mouse0');
    tick();
    expect(input.button('ability.primary')).toMatchObject({ released: true, held: false });

    input.press('KeyE');
    tick();
    expect(input.button('ability.secondary')).toMatchObject({ pressed: true, held: true });
  });

  it('clear() drops held keys without emitting edges', () => {
    const { input, tick } = setup();
    input.press('KeyW');
    tick();
    input.clear();
    tick();
    expect(input.button('move.forward')).toMatchObject({ held: false, released: false });
    expect(input.move).toEqual({ x: 0, y: 0 });
  });

  it('normalizes diagonal movement', () => {
    const { input, tick } = setup();
    input.press('KeyW');
    input.press('KeyD');
    tick();
    expect(input.move.x).toBeCloseTo(Math.SQRT1_2);
    expect(input.move.y).toBeCloseTo(Math.SQRT1_2);
    input.press('KeyA');
    tick();
    expect(input.move).toEqual({ x: 0, y: 1 });
  });
});

describe('tap versus hold', () => {
  function holdFor(ticks: number) {
    const { input, tick, sprint } = setup();
    input.press('ShiftLeft');
    tick();
    for (let i = 1; i < ticks; i++) tick();
    input.release('ShiftLeft');
    tick();
    return sprint();
  }

  it('reports a tap on release, once', () => {
    const { input, tick, sprint } = setup();
    input.press('ShiftLeft');
    tick();
    expect(sprint().tapped).toBe(false);
    input.release('ShiftLeft');
    tick();
    expect(sprint().tapped).toBe(true);
    tick();
    expect(sprint().tapped).toBe(false);
  });

  it('sprints from the first held tick and confirms at the threshold', () => {
    const { input, tick, sprint } = setup();
    input.press('ShiftLeft');
    tick();
    expect(sprint()).toMatchObject({ held: true, confirmed: false });
    for (let i = 0; i < 11; i++) tick(); // 11 ticks = 0.183 s
    expect(sprint()).toMatchObject({ held: true, confirmed: true });
  });

  it('splits tap and hold at the threshold', () => {
    expect(holdFor(10).tapped).toBe(true); // 0.167 s
    expect(holdFor(11).tapped).toBe(false); // 0.183 s
  });

  it('counts a press and release inside one tick as a tap', () => {
    const { input, tick, sprint } = setup();
    input.press('ShiftLeft');
    input.release('ShiftLeft');
    tick();
    expect(sprint().tapped).toBe(true);
  });

  it('does not tap when released and re-pressed inside one tick', () => {
    const { input, tick, sprint } = setup();
    input.press('ShiftLeft');
    tick();
    input.release('ShiftLeft');
    input.press('ShiftLeft');
    tick();
    expect(sprint()).toMatchObject({ held: true, tapped: false });
  });
});

describe('ActionBuffer', () => {
  it('consumes a press inside the window exactly once', () => {
    const buffer = new ActionBuffer();
    buffer.press('jump', 1);
    expect(buffer.consume('jump', 1.1, 0.12)).toBe(true);
    expect(buffer.consume('jump', 1.1, 0.12)).toBe(false);
  });

  it('expires outside the window, inclusive at the edge', () => {
    const buffer = new ActionBuffer();
    buffer.press('dodge', 1);
    expect(buffer.consume('dodge', 1.2, 0.15)).toBe(false);
    expect(buffer.consume('dodge', 1.15, 0.15)).toBe(true);
  });

  it('keeps actions separate and allows a zero window on the press tick', () => {
    const buffer = new ActionBuffer();
    expect(buffer.consume('slide', 0, 1)).toBe(false);
    buffer.press('slide', 2);
    expect(buffer.consume('jump', 2, 1)).toBe(false);
    expect(buffer.consume('slide', 2, 0)).toBe(true);
  });
});

describe('key labels and held keys', () => {
  it('names modifiers without their side', () => {
    expect(['ShiftLeft', 'ControlRight', 'AltLeft', 'Space'].map(keyLabel))
      .toEqual(['Shift', 'Ctrl', 'Alt', 'Space']);
    expect(['KeyW', 'Digit1', 'Mouse2', 'F1'].map(keyLabel)).toEqual(['W', '1', 'RMB', 'F1']);
  });

  it('reads an action as held for any of its codes, before a tick samples it', () => {
    const { input } = setup();
    input.press('KeyC');
    expect(input.isHeld('slide')).toBe(true);
    input.release('KeyC');
    expect(input.isHeld('slide')).toBe(false);
  });
});

it('samples analog movement alongside held actions and clears both on reset', () => {
  const { input, tick } = setup();
  input.stick.x = -.3;
  input.stick.y = .4;
  input.press('Mouse0');
  expect(tick().move).toEqual({ x: -.3, y: .4 });
  expect(input.button('ability.primary').held).toBe(true);
  input.press('KeyW');
  const { x, y } = tick().move;
  expect(Math.hypot(x, y)).toBeCloseTo(1);
  input.clear();
  expect(tick().move).toEqual({ x: 0, y: 0 });
  expect(input.button('ability.primary').held).toBe(false);
});
