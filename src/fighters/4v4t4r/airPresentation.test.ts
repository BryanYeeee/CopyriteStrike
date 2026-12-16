import RAPIER from '@dimforge/rapier3d-compat';
import { Vector3 } from 'three';
import { beforeAll, expect, it } from 'vitest';
import { SIM_DT } from '../../core/constants';
import { createSim } from '../../movement/testHarness';
import { createPose } from '../../presentation/pose';
import { ProceduralRig } from '../../presentation/ProceduralRig';
import { airSeat, flightPitch, glidePose } from './airPoses';
import { fourAvatar } from './definition';
import { avatarParts, GOLD } from './look';
import { Glider } from './vfx/Glider';

beforeAll(async () => { await RAPIER.init(); });

it('folds both legs above the ball and aligns glider grips with both hands at character scale', () => {
  const rig = new ProceduralRig(avatarParts(), GOLD);
  const pose = createPose();
  const wing = new Glider();
  rig.root.add(wing.mesh);
  rig.root.scale.setScalar(1.33);
  rig.root.rotation.y = 1.2;
  rig.root.position.set(4, 6, 8);
  airSeat(pose, 0.5);
  rig.apply(pose, 1, 1);
  for (const foot of ['footL', 'footR'] as const) {
    const point = rig.root.worldToLocal(rig.jointPosition(foot, new Vector3()));
    expect(point.y).toBeGreaterThan(0.8);
    expect(point.z).toBeLessThan(-0.15);
  }
  glidePose(pose, 0.5);
  rig.apply(pose, 1, 1);
  wing.update(rig, true);
  expect(wing.mesh.scale.x).toBeGreaterThan(0.9);
  for (const side of ['L', 'R'] as const) {
    const grip = wing.mesh.localToWorld(new Vector3(side === 'L' ? -0.74 : 0.74, 0, 0));
    expect(grip.distanceTo(rig.socket(`hand${side}`, new Vector3()))).toBeLessThan(0.001);
  }
  const pitch = flightPitch(new Vector3(0, -25, -16));
  glidePose(pose, 0.5, pitch);
  rig.apply(pose, 1, 1);
  wing.update(rig, true, pitch);
  expect(wing.mesh.visible).toBe(true);
  expect(wing.mesh.rotation.x).toBeLessThan(-0.7);
  const tip = new Vector3();
  wing.wingtip(1, tip);
  expect(tip.y).toBeGreaterThan(wing.mesh.position.y + 0.2);
  const grip = wing.mesh.localToWorld(new Vector3(0.74, 0, 0));
  expect(grip.distanceTo(rig.socket('handR', new Vector3()))).toBeLessThan(0.001);
  wing.update(rig, false);
  expect(wing.mesh.visible).toBe(false);
  wing.dispose();
  rig.dispose();
});

it('shows Windburst charge, release and cancellation without cooldown', () => {
  const sim = createSim({ def: fourAvatar });
  const presenter = fourAvatar.createPresenter({
    def: fourAvatar, events: sim.events, tuning: sim.motor.baseTuning, store: sim.store,
  });
  const primary = sim.fighter.abilityModules.find(m => m.id === '4v4t4r.primary')!;
  const drawing = () => {
    const snapshot = sim.motor.interpolate(1);
    presenter.update(snapshot, SIM_DT);
    primary.present!({ snapshot, presenter, alpha: 1 }, SIM_DT);
    return primary.visual!.visible;
  };
  sim.hold('ability.primary');
  sim.run(0.25);
  expect(drawing()).toBe(true);
  sim.run(4);
  expect(drawing()).toBe(true);
  expect(primary.status!().progress).toBe(1);
  expect(primary.status!().cooldown).toBe(0);
  sim.releaseAll();
  sim.step();
  expect(drawing()).toBe(true);
  for (let i = 0; i < 40; i++) drawing();
  expect(drawing()).toBe(false);
  sim.hold('ability.primary');
  sim.run(0.25);
  expect(drawing()).toBe(true);
  sim.hold('ability.d4');
  sim.step();
  expect(drawing()).toBe(false);
  presenter.dispose();
  sim.fighter.dispose();
});
