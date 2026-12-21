import { Bone, Box3, SkinnedMesh, Vector3 } from 'three';
import { expect, it } from 'vitest';
import { TuningStore } from '../../config/TuningStore';
import { inputSection } from '../../config/sections/input';
import { EventBus } from '../../core/EventBus';
import { createSnapshot } from '../../movement/snapshot';
import { createPose, JOINTS, type JointName } from '../../presentation/pose';
import { registerMovementTuning } from '../createFighter';
import { Cape, capeSection } from './cape';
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
    snap.velocity.set(0, 0, -16);
    settle(presenter, snap);
    const right = presenter.getSocket('handR', new Vector3());
    expect(right.z).toBeLessThan(presenter.getSocket('chest', new Vector3()).z);
    snap.pose = 'idle';
    snap.velocity.set(0, 0, 0);
    settle(presenter, snap);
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

it('lifts the cape with speed, each joint lagging the one above', () => {
  const tuning = new TuningStore().register(capeSection, { owner: 'mman' });
  const still = { ...tuning, flutter: 0, idleBillow: 0 };
  const lift = (speed: number, frames: number) => {
    const cape = new Cape();
    const pose = createPose();
    const snap = createSnapshot();
    snap.velocity.set(0, 0, -speed);
    for (let i = 0; i < frames; i++) cape.update(pose, snap, 1 / 60, still, 0, null);
    // World angle of each segment: the joints' turns add up down the chain.
    let angle = 0;
    return ['scarf1', 'scarf2', 'scarf3'].map((joint) => {
      angle += pose.angles[JOINTS.indexOf(joint as JointName) * 3]!;
      return -angle;
    });
  };
  expect(lift(8, 240)[0]!).toBeGreaterThan(lift(0, 240)[0]!);
  expect(lift(16, 240)[0]!).toBeGreaterThan(lift(8, 240)[0]!);
  const early = lift(16, 8);
  expect(early[0]!).toBeGreaterThan(early[1]!);
  expect(early[1]!).toBeGreaterThan(early[2]!);
});

it('dips, then rotates into the flight pitch without a jump, and back out', () => {
  const presenter = createPresenter();
  const snap = createSnapshot();
  const lean = () => {
    const joints = jointsOf(presenter);
    presenter.root.updateMatrixWorld(true);
    const spine = joints.neck.getWorldPosition(new Vector3())
      .sub(joints.hips.getWorldPosition(new Vector3()));
    return Math.atan2(Math.hypot(spine.x, spine.z), spine.y);
  };
  try {
    settle(presenter, snap);
    let last = lean();
    snap.pose = FLIGHT;
    snap.velocity.set(0, 0, -16);
    for (let i = 0; i < 90; i++) {
      if (i === 45) {
        expect(last).toBeGreaterThan(0.9);
        snap.pose = 'fall';
      }
      presenter.update(snap, 1 / 60);
      expect(Math.abs(lean() - last), `frame ${i}`).toBeLessThan(0.25);
      last = lean();
    }
    expect(last).toBeLessThan(0.3);
  } finally {
    presenter.dispose();
  }
});

it('comes out of the back roll in an X: hands and feet flung wide', () => {
  const presenter = createPresenter();
  const snap = createSnapshot();
  snap.pose = 'mman.dodge.brake';
  try {
    settle(presenter, snap);
    const joints = jointsOf(presenter);
    const at = (name: JointName) => joints[name].getWorldPosition(new Vector3());
    const middle = at('chest').y;
    for (const [name, side] of [['handL', -1], ['handR', 1], ['footL', -1], ['footR', 1]] as const) {
      expect(at(name).x * side, name).toBeGreaterThan(0.55);
    }
    expect(at('handL').y).toBeGreaterThan(middle);
    expect(at('footL').y).toBeLessThan(middle);
  } finally {
    presenter.dispose();
  }
});

it.each(['left', 'right'])('barrel rolls %s in flight without leaving the flying position', (way) => {
  const presenter = createPresenter();
  const snap = createSnapshot();
  snap.pose = FLIGHT;
  snap.velocity.set(0, 0, -16);
  try {
    settle(presenter, snap);
    const joints = jointsOf(presenter);
    const at = (name: JointName) => joints[name].getWorldPosition(new Vector3());
    snap.pose = `mman.dodge.${way}.fly`;
    snap.velocity.set(way === 'right' ? 14 : -14, 0, 0);
    let rolled = false;
    for (let i = 0; i <= 20; i++) {
      snap.stateProgress = i / 20;
      presenter.update(snap, 1 / 60);
      presenter.root.updateMatrixWorld(true);
      const along = at('neck').sub(at('hips')).normalize();
      // Head stays ahead of the hips and never swings out to a side or overhead.
      expect(along.z, `frame ${i}`).toBeLessThan(-0.7);
      expect(Math.abs(along.x), `frame ${i}`).toBeLessThan(0.3);
      // Halfway round, his left and right have swapped.
      if (at('upperArmL').x > at('upperArmR').x) rolled = true;
    }
    expect(rolled).toBe(true);
  } finally {
    presenter.dispose();
  }
});
