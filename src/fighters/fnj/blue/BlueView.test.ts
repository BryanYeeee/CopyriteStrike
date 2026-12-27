import { Vector3 } from 'three';
import { expect, it } from 'vitest';
import { LIMBS } from './limbs';
import { BlueView } from './BlueView';

/** Three seconds of turning flight at 144 frames a second. */
function fly(each: (view: BlueView, at: Vector3, frame: number) => void): void {
  const view = new BlueView(), at = new Vector3(), velocity = new Vector3();
  view.begin(0, 2.3);
  for (let i = 0; i < 432; i++) {
    const yaw = 0.8 * Math.sin(i / 90);
    velocity.set(-17 * Math.sin(yaw), 6 * Math.sin(i / 60), -17 * Math.cos(yaw));
    at.addScaledVector(velocity, 1 / 144);
    view.update(1 / 144, at, velocity, yaw);
    each(view, at, i);
  }
  view.dispose();
}

it('is drawn exactly where he is, and turns without a jerk', () => {
  const last = new Vector3(0, 0, -1);
  fly((view, at, i) => {
    expect(view.middle.distanceTo(at)).toBeLessThan(1e-9);
    if (i > 0) expect(view.dir.angleTo(last)).toBeLessThan(0.03);
    last.copy(view.dir);
  });
});

it('never flips over at the top of a climb', () => {
  const view = new BlueView(), up = new Vector3(0, 17, 0), at = new Vector3();
  view.begin(0.5, 2.3);
  for (let i = 0; i < 200; i++) view.update(1 / 144, at, up, 0.5);
  expect(Math.atan2(-view.dir.x, -view.dir.z)).toBeCloseTo(0.5, 2);
  expect(view.dir.y).toBeLessThan(0.9);
  view.dispose();
});

it('cuts the air with every limb', () => {
  const view = new BlueView(), at = new Vector3(), still = new Vector3();
  view.begin(0, 2.3);
  for (const limb of LIMBS) {
    view.strike(limb, 0.18, 0, 0, -6);
    view.update(1 / 60, at, still, 0);
    expect(view.wild.weight(limb)).toBeGreaterThan(0);
    expect(view.swipes.root.children.some((c) => c.visible)).toBe(true);
    for (let i = 0; i < 40; i++) view.update(1 / 60, at, still, 0);
    expect(view.swipes.root.children.some((c) => c.visible)).toBe(false);
  }
  view.dispose();
});
