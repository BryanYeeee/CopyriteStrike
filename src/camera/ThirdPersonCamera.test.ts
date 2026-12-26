import { PerspectiveCamera, Vector3 } from 'three';
import { describe, expect, it } from 'vitest';
import { cameraSection } from '../config/sections/camera';
import { TuningStore } from '../config/TuningStore';
import type { PhysicsQueries } from '../physics/PhysicsWorld';
import { createSnapshot } from '../movement/snapshot';
import { ThirdPersonCamera } from './ThirdPersonCamera';

function setup(height = 2, aspect = 16 / 9, groupHeight?: number) {
  const view = new PerspectiveCamera(72, aspect, 0.1, 1500);
  const tuning = new TuningStore().register(cameraSection);
  const physics: PhysicsQueries = { raycast: () => false, castSphere: () => false };
  const camera = new ThirdPersonCamera(view, tuning, physics, {
    height: () => height, selectionHeight: () => groupHeight, runSpeed: () => 5, transitionTime: () => 0, scale: () => 1,
  });
  const snap = createSnapshot();
  camera.reset(0);
  camera.update(snap, 0);
  return { camera, view, snap, physics, duration: tuning.selectTime };
}

describe('fighter selection camera', () => {
  it('orbits in front, leaving gameplay aim untouched, and reverses along the same path', () => {
    const { camera, view, snap, duration } = setup();
    const start = view.position.clone();
    const rotation = view.quaternion.clone();
    camera.update(snap, duration / 2, true);
    const mid = view.position.clone();
    expect(Math.abs(mid.x)).toBeGreaterThan(3);
    camera.update(snap, duration / 2, true);
    expect(view.position.z).toBeLessThan(-2);
    expect(camera.aimPosition.distanceTo(start)).toBeLessThan(1e-6);
    expect(camera.yaw).toBe(0);
    expect(camera.pitch).toBe(-0.15);
    camera.update(snap, duration / 2, false);
    expect(view.position.distanceTo(mid)).toBeLessThan(1e-6);
    camera.update(snap, duration / 2, false);
    expect(view.position.distanceTo(start)).toBeLessThan(1e-6);
    expect(view.quaternion.angleTo(rotation)).toBeCloseTo(0);
    expect(view.fov).toBeCloseTo(72);
  });

  it.each([[1.45, 4 / 3], [2.05, 21 / 9]])('frames a %s m fighter left of the roster', (height, aspect) => {
    const { camera, view, snap, duration } = setup(height, aspect);
    snap.position.set(20, 3, -5);
    snap.facingYaw = Math.PI / 2;
    camera.update(snap, duration, true);
    view.updateMatrixWorld();
    expect(view.position.x).toBeLessThan(snap.position.x);
    const head = new Vector3(0, height, 0).add(snap.position).project(view);
    expect(head.x).toBeLessThan(-0.1);
    expect(head.x).toBeGreaterThan(-0.6);
    expect(head.y).toBeGreaterThan(0.55);
    expect(head.y).toBeLessThan(0.95);
  });

  it('keeps the arena camera out of a wall without pushing the view inside the fighter', () => {
    const { camera, view, snap, physics, duration } = setup();
    physics.castSphere = (_origin, _radius, dir, _length, _mask, hit) => {
      if (dir.z > -0.9) return false;
      hit.distance = 0.4;
      return true;
    };
    camera.update(snap, duration, true);
    expect(view.position.z).toBeLessThan(-2);
    expect(view.position.clone().add(camera.backdropOffset!).z).toBeGreaterThan(-0.4);
    camera.update(snap, duration, false);
    expect(camera.backdropOffset).toBeNull();
  });

  it('centres the subject above the controls in portrait orientation', () => {
    const { camera, view, snap, duration } = setup(2, 390 / 844);
    camera.update(snap, duration, true);
    view.updateMatrixWorld();
    const head = new Vector3(0, 2, 0).project(view);
    expect(head.x).toBeCloseTo(0);
    expect(head.y).toBeGreaterThan(0.4);
    expect(head.y).toBeLessThan(0.75);
  });

  it.each([16 / 9, 4 / 3, 729 / 824, 390 / 844])('keeps both figures clear of the roster at aspect %s', aspect => {
    const { camera, view, snap, duration } = setup(1.24, aspect, 2.16);
    camera.update(snap, duration, true);
    view.updateMatrixWorld();
    for (const x of [-0.82, 0.82]) {
      for (const y of [0, 2.1]) {
        const point = new Vector3(x, y, 0).project(view);
        expect(Math.abs(point.x)).toBeLessThan(1);
        expect(Math.abs(point.y)).toBeLessThan(1);
        if (aspect > 1) expect(point.x).toBeLessThan(0.16);
        else expect(point.y).toBeGreaterThan(-0.08);
      }
    }
  });

  it('can close partway through opening, even when facing crosses the yaw wrap', () => {
    const { camera, view, snap, duration } = setup();
    const start = view.position.clone();
    snap.facingYaw = -0.4;
    camera.update(snap, duration / 2, true);
    const mid = view.position.clone();
    snap.facingYaw += Math.PI * 2;
    camera.update(snap, 0, false);
    expect(view.position.distanceTo(mid)).toBeLessThan(1e-6);
    camera.update(snap, duration / 2, false);
    expect(view.position.distanceTo(start)).toBeLessThan(1e-6);
  });
});

it('eases to a requested look after its delay, with the mouse still adding', () => {
  const { camera } = setup();
  camera.lookTurn(2, 0.4, 0.1, 0.3);
  camera.applyLook(0, 0, 0.1);
  expect(camera.yaw).toBeCloseTo(0);
  for (let i = 0; i < 30; i++) camera.applyLook(i === 5 ? 100 : 0, 0, 0.011);
  const nudge = 100 * (new TuningStore().register(cameraSection).sensitivity * Math.PI) / 180;
  expect(camera.yaw).toBeCloseTo(2 - nudge, 5);
  expect(camera.pitch).toBeCloseTo(0.4, 5);
});

it('puts the crosshair on a point it is asked to look at', () => {
  const { camera, view, snap } = setup();
  const at = snap.position.clone().add({ x: 4, y: 3, z: -2 } as never);
  camera.update(snap, 0.016);
  camera.lookTurn(0, 0, 0, 0.1, at, 1);
  for (let i = 0; i < 40; i++) {
    camera.applyLook(0, 0, 0.016);
    camera.update(snap, 0.016);
  }
  const toPoint = at.clone().setY(at.y + 1).sub(view.position).normalize();
  const forward = view.getWorldDirection(at.clone());
  expect(forward.angleTo(toPoint)).toBeLessThan(0.03);
});
