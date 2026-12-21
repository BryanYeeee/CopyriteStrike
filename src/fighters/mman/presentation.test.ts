import { Bone, Box3, SkinnedMesh, Vector3 } from 'three';
import { expect, it } from 'vitest';
import { TuningStore } from '../../config/TuningStore';
import { inputSection } from '../../config/sections/input';
import { EventBus } from '../../core/EventBus';
import { createSnapshot } from '../../movement/snapshot';
import { JOINTS, type JointName } from '../../presentation/pose';
import { registerMovementTuning } from '../createFighter';
import { mman } from './definition';
import { FLIGHT } from './flight';

/** The rig's bones, in JOINTS order. */
function jointsOf(presenter: ReturnType<typeof createPresenter>) {
  let bones: Bone[] = [];
  presenter.root.traverse((o) => { if (o instanceof SkinnedMesh) bones = o.skeleton.bones; });
  return Object.fromEntries(JOINTS.map((j, i) => [j, bones[i]!])) as Record<JointName, Bone>;
}

function createPresenter() {
  const store = new TuningStore();
  const tuning = registerMovementTuning(mman, store, store.register(inputSection));
  return mman.createPresenter({ def: mman, events: new EventBus(), store, tuning });
}

it('leads with one fist in flight and returns both hands to the belt at rest', () => {
  const presenter = createPresenter();
  const snap = createSnapshot();
  try {
    snap.pose = FLIGHT;
    snap.velocity.set(0, 0, -30);
    presenter.update(snap, 1);
    const right = presenter.getSocket('handR', new Vector3());
    expect(right.z).toBeLessThan(presenter.getSocket('chest', new Vector3()).z);
    snap.pose = 'idle';
    snap.velocity.set(0, 0, 0);
    presenter.update(snap, 1);
    const left = presenter.getSocket('handL', new Vector3());
    presenter.getSocket('handR', right);
    expect(left.x).toBeCloseTo(-right.x);
    expect(left.y).toBeCloseTo(right.y);
    expect(right.y).toBeLessThan(presenter.getSocket('chest', new Vector3()).y);
  } finally {
    presenter.dispose();
  }
});

function settle(presenter: ReturnType<typeof createPresenter>, snap = createSnapshot()) {
  for (let i = 0; i < 90; i++) presenter.update(snap, 1 / 60);
  presenter.root.updateMatrixWorld(true);
}

const bone = (presenter: ReturnType<typeof createPresenter>, name: string) =>
  presenter.getSocket(name as 'chest', new Vector3());

it('idles with one knee bent and one leg straight, floating over an unmoved root', () => {
  const presenter = createPresenter();
  try {
    settle(presenter);
    expect(presenter.root.position.y).toBe(0);
    const bounds = new Box3().setFromObject(presenter.root, true);
    expect(bounds.min.y).toBeGreaterThan(0.1);
    expect(bounds.min.y).toBeLessThan(0.45);
    const joints = jointsOf(presenter);
    expect(Math.abs(joints.shinL.rotation.x)).toBeGreaterThan(0.5);
    expect(Math.abs(joints.shinR.rotation.x)).toBeLessThan(0.15);
  } finally {
    presenter.dispose();
  }
});

it.each([1, -1])('strafing lays him near level with his head leading (side %i)', (side) => {
  const presenter = createPresenter();
  const snap = createSnapshot();
  snap.pose = 'run';
  snap.velocity.set(8 * side, 0, 0);
  try {
    settle(presenter, snap);
    const joints = jointsOf(presenter);
    const head = joints.head.getWorldPosition(new Vector3());
    const hips = joints.hips.getWorldPosition(new Vector3());
    expect((head.x - hips.x) * side).toBeGreaterThan(0.5);
    expect(Math.abs(head.y - hips.y)).toBeLessThan(0.35);
    expect(bone(presenter, 'chest').y).toBeGreaterThan(0.5);
  } finally {
    presenter.dispose();
  }
});
