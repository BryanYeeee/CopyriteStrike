import { BoxGeometry, BufferAttribute, MathUtils, Vector3 } from 'three';
import { expect, it } from 'vitest';
import { F_STROKES, strokeCue } from '../combo/strokes';
import { follow } from './body';
import { jMoveFor } from './jMoves';
import { angleAt, moveFor, swingDir } from './moves';
import { sliceBlade } from './sliceBlade';

it('gives every stroke of every sword its own move, free or not', () => {
  for (const [sword, strokes] of Object.entries(F_STROKES)) {
    const moves = strokes.map((_, i) => moveFor(strokeCue(sword, i, false)));
    expect(new Set(moves).size).toBe(strokes.length);
    moves.forEach((move, i) => expect(moveFor(strokeCue(sword, i, true))).toBe(move));
  }
});

it('points the blade at the target on contact, from behind him, without a jump', () => {
  const forward = new Vector3(0.3, -0.2, -1).normalize(), way = new Vector3(), last = new Vector3();
  for (const cue of ['grass0', 'grass2', 'night2', 'night5', 'demon2', 'cleave', 'snare']) {
    const move = moveFor(cue);
    expect(swingDir(move, forward, angleAt(move, 1), way).distanceTo(forward)).toBeLessThan(1e-6);
    expect(Math.abs(angleAt(move, 0.5))).toBeCloseTo(MathUtils.degToRad(move.back));
    swingDir(move, forward, angleAt(move, 0), last);
    for (let q = 0.005; q <= 2; q += 0.005) {
      expect(swingDir(move, forward, angleAt(move, q), way).distanceTo(last)).toBeLessThan(0.2);
      last.copy(way);
    }
  }
});

it('brings J back to rest at the end of every attack that ends', () => {
  for (const cue of ['jab0', 'jab0-free', 'hammer', 'bat', 'throw']) {
    const move = jMoveFor(cue);
    for (const track of [move.bend, move.twist, move.lunge, move.kick, move.hop, move.step, move.squash]) {
      expect(follow(track, 2)).toBeCloseTo(0);
    }
  }
  expect(jMoveFor('jab0-free')).toBe(jMoveFor('jab0'));
});

it('cuts a blade into bands without changing its shape', () => {
  const box = new BoxGeometry(0.2, 1, 0.1);
  box.setAttribute('color', new BufferAttribute(new Float32Array(box.getAttribute('position').count * 3).fill(1), 3));
  const cut = sliceBlade(box, 10);
  const p = cut.getAttribute('position');
  let area = 0;
  const [a, b, c] = [new Vector3(), new Vector3(), new Vector3()];
  for (let i = 0; i < p.count; i += 3) {
    a.fromBufferAttribute(p, i); b.fromBufferAttribute(p, i + 1); c.fromBufferAttribute(p, i + 2);
    expect(Math.max(a.y, b.y, c.y) - Math.min(a.y, b.y, c.y)).toBeLessThan(0.1 + 1e-6);
    area += b.sub(a).cross(c.sub(a)).length() / 2;
  }
  expect(area).toBeCloseTo(2 * (0.2 + 0.1) * 1 + 2 * 0.02);
});
