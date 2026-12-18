import { Quaternion, Vector3 } from 'three';
import { describe, expect, it } from 'vitest';
import { createPose } from '../../../presentation/pose';
import { ProceduralRig } from '../../../presentation/ProceduralRig';
import { WindmillView } from './WindmillView';
import { breakdanceSection, type BreakdanceTuning } from './tuning';
import { chestness, cycleOf, windmillAttitude, windmillPose, windmillRoll } from './windmillPoses';

const TAU = Math.PI * 2;
const tuning = Object.fromEntries(
  Object.entries(breakdanceSection.params).map(([k, p]) => [k, p.def]),
) as unknown as BreakdanceTuning;

/** Which way his belly faces. */
const belly = (q: Quaternion) => new Vector3(0, 0, -1).applyQuaternion(q);

describe('windmill cycle', () => {
  it('rolls from his back, over a shoulder, to his chest, over the other shoulder and back, never backwards', () => {
    let last = 0;
    for (let i = 0; i <= 200; i++) {
      const r = windmillRoll(i / 200);
      expect(r).toBeGreaterThanOrEqual(last - 1e-9);
      last = r;
    }
    expect(windmillRoll(0.1)).toBe(0);
    expect(windmillRoll(0.425)).toBeCloseTo(Math.PI / 2, 1);
    expect(windmillRoll(0.6)).toBeCloseTo(Math.PI);
    expect(windmillRoll(0.875)).toBeCloseTo(Math.PI * 1.5, 1);
    expect(windmillRoll(0.9999)).toBeCloseTo(TAU, 1);
    expect(chestness(0)).toBe(0);
    expect(chestness(Math.PI)).toBeCloseTo(1);
  });

  it('turns the body over with it: belly up on his back, down on his chest', () => {
    const q = new Quaternion();
    expect(belly(windmillAttitude(0.1, 1, q)).y).toBeGreaterThan(0.5);
    expect(belly(windmillAttitude(0.6, 1, q)).y).toBeLessThan(-0.3);
    expect(belly(windmillAttitude(0.1, 0, q)).y).toBeCloseTo(0); // upright when eased out
  });

  it('lifts his hips and changes the pose between his back and his chest', () => {
    const a = createPose();
    const b = createPose();
    windmillPose(a, 0.1, 0, false);
    windmillPose(b, 0.6, 0, false);
    expect(Array.from(a.angles)).not.toEqual(Array.from(b.angles));
    expect(b.drop).toBeLessThan(a.drop); // hips high on his chest
  });

  it('wraps the angle into a cycle', () => {
    expect(cycleOf(TAU * 3.25)).toBeCloseTo(0.25);
    expect(cycleOf(-TAU * 0.25)).toBeCloseTo(0.75);
  });
});

describe('WindmillView', () => {
  const snap = (pose: string, extra: object = {}) =>
    ({ pose, timeInState: 0, stateProgress: 0, ...extra }) as never;

  it('turns the legs\' circle and the body roll with the sim angle', () => {
    const view = new WindmillView(tuning);
    const rig = new ProceduralRig([], 0xffffff);
    const at = (angle: number) => {
      view.set(angle);
      view.begin(snap('jchrist.breakdance'));
      for (let i = 0; i < 90; i++) view.finish(rig, snap('jchrist.breakdance'), 1 / 60);
      return { cycle: view.cycle, spin: rig.spin.clone(), tilt: rig.tilt.clone() };
    };
    const back = at(TAU * 0.1);
    const chest = at(TAU * 0.6);
    expect(back.cycle).toBeCloseTo(0.1);
    expect(belly(back.spin).y).toBeGreaterThan(0.5);
    expect(belly(chest.spin).y).toBeLessThan(-0.3);
    // The circle is the angle about the vertical.
    const expected = new Quaternion().setFromAxisAngle(new Vector3(0, 1, 0), TAU * 0.6);
    expect(chest.tilt.angleTo(expected)).toBeCloseTo(0, 3);
  });

  it('keeps him upright in the air spin, with the circle still turning', () => {
    const view = new WindmillView(tuning);
    const rig = new ProceduralRig([], 0xffffff);
    view.set(1);
    view.begin(snap('jchrist.breakdanceAir'));
    for (let i = 0; i < 120; i++) view.finish(rig, snap('jchrist.breakdanceAir'), 1 / 60);
    expect(view.air).toBe(true);
    expect(Math.abs(belly(rig.spin).y)).toBeLessThan(0.1);
    expect(rig.tilt.angleTo(new Quaternion())).toBeGreaterThan(0.5);
  });

  it('falls back to time for remote players that get no sim angle', () => {
    const view = new WindmillView(tuning);
    view.begin(snap('jchrist.breakdance', { timeInState: 0.25 }));
    expect(view.cycle).toBeCloseTo(cycleOf(0.25 * tuning.windmillRate * TAU));
  });
});
