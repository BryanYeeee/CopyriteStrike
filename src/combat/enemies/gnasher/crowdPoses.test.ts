import { expect, it } from 'vitest';
import { bakePoses, FRAMES, JOINTS, paceFor, STEPS, strides } from './crowdPoses';
import { bodySize } from './GnasherRig';

const { data } = bakePoses();
/** A limb's foot or hand in a row, in the body's own space: forward is +Z. */
const foot = (row: number, limb: number) => {
  const at = (row * JOINTS + 9 + limb * 3) * 12;
  return { x: data[at + 3], y: data[at + 7], z: data[at + 11] };
};

it('bakes a whole pose into every row', () => {
  for (let i = 0; i < FRAMES * JOINTS; i++) {
    const m = data.subarray(i * 12, i * 12 + 12);
    expect(m.every(Number.isFinite)).toBe(true);
    const x = m[0], y = m[4], z = m[8];
    expect(Math.hypot(x, y, z)).toBeGreaterThan(0.5);
  }
});

it('moves planted feet back exactly as fast as the body covers ground', () => {
  for (const [pace, limbs] of [[0, 2], [1, 4], [2, 4]]) {
    // The ground one frame covers, in a body of size 1.
    const step = 1 / (STEPS * strides(1, pace, 1));
    let checked = 0;
    for (let limb = 0; limb < limbs; limb++) {
      const ground = Math.min(...Array.from({ length: STEPS }, (_, k) => foot(pace * STEPS + k, limb).y));
      for (let k = 0; k < STEPS; k++) {
        const a = foot(pace * STEPS + k, limb), b = foot(pace * STEPS + ((k + 1) % STEPS), limb);
        if (a.y > ground + 0.001 || b.y > ground + 0.001) continue;
        checked++;
        expect(Math.abs(a.z - b.z - step)).toBeLessThan(0.05);
      }
    }
    expect(checked).toBeGreaterThan(limbs * 2);
  }
});

it('turns big bodies over more slowly than small ones', () => {
  expect(strides(10, 2, bodySize(1))).toBeLessThan(strides(10, 2, bodySize(0)));
});

it('changes pace with speed, without flickering at the changeover', () => {
  expect(paceFor(2, 0)).toBe(0);
  expect(paceFor(8, 0)).toBe(1);
  expect(paceFor(20, 0)).toBe(2);
  expect(paceFor(5, 1)).toBe(1);
  expect(paceFor(5, 0)).toBe(0);
  expect(paceFor(0, 2)).toBe(0);
});
