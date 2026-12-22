import { expect, it } from 'vitest';
import { PressGesture } from './PressGesture';

const down = { pressed: true, held: true, released: false, heldTime: 0 };
const idle = { pressed: false, held: false, released: false, heldTime: 0 };
const up = { ...idle, released: true, heldTime: 0.1 };

it('distinguishes a coalesced tap, switch cancellation, held release and input clear', () => {
  const press = new PressGesture();
  expect(press.update({ ...up, pressed: true }, 0.18, 0)).toBe('tap');
  expect(press.update(down, 0.18, 0)).toBe('idle');
  expect(press.update({ ...down, pressed: false, heldTime: 0.18 }, 0.18, 0)).toBe('holdStart');
  expect(press.update({ ...up, heldTime: 0.3 }, 0.18, 1)).toBe('cancel');
  expect(press.update(down, 0.18, 1)).toBe('idle');
  expect(press.update({ ...up, heldTime: 0.18 }, 0.18, 1)).toBe('holdRelease');
  expect(press.update(down, 0.18, 1)).toBe('idle');
  expect(press.update(idle, 0.18, 1)).toBe('cancel');
});
