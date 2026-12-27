import { Mesh, Vector3, type Object3D } from 'three';
import { expect, it } from 'vitest';
import { LIMBS } from './limbs';
import { BlueView } from './BlueView';
import { headDepth } from './body';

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

it('keeps his wings out of his head, whatever he does', () => {
  const at = new Vector3(), point = new Vector3(), velocity = new Vector3();
  const worst: Record<string, number> = {};
  const measure = (view: BlueView, what: string): void => {
    const wings: Object3D[] = [];
    // His head joint carries his bite's teeth, so it can be found by them.
    const head = view.head;
    view.rig.root.updateMatrixWorld(true);
    view.rig.root.traverse((o) => { if (o.name === 'wing') wings.push(o); });
    expect(wings).toHaveLength(2);
    for (const wing of wings) for (const part of wing.children as Mesh[]) {
      const shape = part.geometry.getAttribute('position');
      for (let i = 0; i < shape.count; i += 2) {
        part.localToWorld(point.fromBufferAttribute(shape, i));
        worst[what] = Math.min(worst[what] ?? Infinity, headDepth(head.worldToLocal(point)));
      }
    }
  };
  const view = new BlueView();
  for (const [what, x, y, z] of [['hover', 0, 0, 0], ['fly', 0, 0, -25], ['climb', 0, 17, -5], ['dive', 0, -17, -5]] as const) {
    view.begin(0, 2.3);
    velocity.set(x, y, z);
    for (let i = 0; i < 90; i++) { view.update(1 / 60, at, velocity, 0); measure(view, what); }
  }
  // The whole flurry, each hit over the end of the last, at someone in front and behind.
  velocity.set(0, 0, 0);
  for (const z of [-6, 6]) for (const limb of LIMBS) {
    view.strike(limb, 0.18, 1, 0, z);
    for (let i = 0; i < 11; i++) { view.update(1 / 60, at, velocity, 0); measure(view, limb); }
  }
  view.dart = 1;
  for (let i = 0; i < 30; i++) { view.update(1 / 60, at, velocity.set(0, 0, -42), 0); measure(view, 'home'); }
  view.dispose();
  for (const [what, depth] of Object.entries(worst)) expect(depth, what + JSON.stringify(worst)).toBeGreaterThan(1.02);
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
