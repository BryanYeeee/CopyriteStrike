import * as THREE from 'three';
import { expect, it } from 'vitest';
import { TuningStore } from '../../../config/TuningStore';
import { CloudRide } from './CloudRide';
import { cloudSection } from './cloud';
import { rideGoal, wingsOnAirJump } from './rideRules';
import { cloudRideSection, wingsSection } from './rideTuning';
import { Wings, wingMotion } from './Wings';

const base = { pose: 'sprint', speed: 12, minSpeed: 1, surfStance: 0, swordOut: false };

it('rides only when running or sprinting fast enough and nothing else owns his feet', () => {
  expect(rideGoal(base)).toBe(1);
  expect(rideGoal({ ...base, pose: 'run' })).toBe(0); // holding forward is not a sprint
  expect(rideGoal({ ...base, speed: 0.5 })).toBe(0);
  for (const pose of ['idle', 'run', 'slide', 'roll', 'jump', 'fall', 'jchrist.breakdance', 'jchrist.ascendY']) {
    expect(rideGoal({ ...base, pose })).toBe(0);
  }
  expect(rideGoal({ ...base, surfStance: 1 })).toBe(0);
  expect(rideGoal({ ...base, swordOut: true })).toBe(0);
});

it('lifts him with the cloud, and not at all below the ride speed or in the excluded moves', () => {
  const store = new TuningStore();
  const ride = new CloudRide(
    store.register(cloudRideSection, { owner: 'jchrist' }), store.register(cloudSection, { owner: 'jchrist' }),
  );
  const frame = (goal: number) => ({
    dt: 1 / 60, time: 0, feet: new THREE.Vector3(), yaw: 0, goal, sprinting: false, grounded: true, height: 2,
  });
  for (let i = 0; i < 60; i++) ride.update(frame(rideGoal({ ...base, speed: 0.5 })));
  expect(ride.lift).toBe(0);
  for (let i = 0; i < 60; i++) ride.update(frame(rideGoal(base)));
  expect(ride.lift).toBeGreaterThan(0.25);
  for (const state of [{ pose: 'slide' }, { pose: 'roll' }, { surfStance: 1 }, { swordOut: true }]) {
    for (let i = 0; i < 90; i++) ride.update(frame(rideGoal({ ...base, ...state })));
    expect(ride.lift).toBe(0);
  }
  ride.dispose();
});

it('grows wings on an air jump that is not a surf trick or a sword jump', () => {
  expect(wingsOnAirJump(false, false)).toBe(true);
  expect(wingsOnAirJump(true, false)).toBe(false);
  expect(wingsOnAirJump(false, true)).toBe(false);
});

it('unfolds, flaps the asked number of times, folds and fades', () => {
  expect(wingMotion(0, 2).open).toBe(0);
  expect(wingMotion(0.15, 2).open).toBe(1);
  expect(wingMotion(1, 2).open).toBe(0);
  // One downstroke is one dip of the flap angle: count the minima.
  const strokes = (flaps: number) => {
    let n = 0;
    for (let k = 1; k < 140; k++) {
      const t0 = 0.15 + k * 0.004;
      const [a, b, c] = [t0 - 0.004, t0, t0 + 0.004].map((t) => wingMotion(t, flaps).flap);
      if (b! < a! && b! <= c! && wingMotion(t0 + 0.04, flaps).flap > b!) n++;
    }
    return n;
  };
  expect(strokes(1)).toBe(1);
  expect(strokes(3)).toBe(3);
  const store = new TuningStore();
  const t = store.register(wingsSection, { owner: 'jchrist' });
  const wings = new Wings(t);
  const origin = new THREE.Vector3(0, 1.5, 0);
  const frame = new THREE.Quaternion();
  wings.update(1 / 60, origin, frame, 1);
  expect(wings.root.visible).toBe(false);
  wings.play();
  wings.update(1 / 60, origin, frame, 1);
  expect(wings.root.visible).toBe(true);
  for (let i = 0; i < 120; i++) wings.update(1 / 60, origin, frame, 1);
  expect(wings.playing).toBe(false);
  for (let i = 0; i < 120; i++) wings.update(1 / 60, origin, frame, 1);
  expect(wings.root.visible).toBe(false);
  wings.dispose();
});
