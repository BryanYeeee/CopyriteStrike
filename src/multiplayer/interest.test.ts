import { expect, it } from 'vitest';
import { movementStride } from './interest';
import type { FighterState } from './protocol';

function moving(x: number): FighterState {
  return {
    fighter: 'spidass', form: null, position: [x, 0, 0], velocity: [12, 0, 0], yaw: 0,
    pose: 'run', state: 'ground', progress: 0, grounded: true, attach: null, aim: [0, 0, -1],
    radius: 0.4, height: 2,
  };
}

it('culls only distant motion for each recipient and restores full rate immediately on approach', () => {
  const rates = [20, 160, 280].map(x => {
    let sent = 0;
    for (let i = 0; i < 8; i++) {
      if (movementStride(moving(i - 1), moving(i), moving(x), i)) sent++;
    }
    return sent;
  });
  expect(rates).toEqual([8, 4, 2]);
  expect(movementStride(moving(0), moving(1), moving(40), 1)).toBe(1);
});

it('sends first snapshots, stops, jumps, teleports and appearance changes without delay', () => {
  const from = moving(0), to = moving(1), peer = moving(300);
  expect(movementStride(null, to, peer, 1)).toBe(1);
  expect(movementStride(from, to, null, 1)).toBe(1);
  for (const change of [
    { velocity: [0, 0, 0] }, { grounded: false }, { position: [90, 0, 0] },
    { fighter: 'george' }, { form: 'alternate' }, { state: 'slide' }, { pose: 'punch' },
  ] as Partial<FighterState>[]) {
    expect(movementStride(from, { ...to, ...change }, peer, 1)).toBe(1);
  }
});
