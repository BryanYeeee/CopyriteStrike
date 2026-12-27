import { Vector3 } from 'three';
import { expect, it } from 'vitest';
import { clearPose, createPose, JOINTS, type JointName, type Pose } from '../../../presentation/pose';
import type { ProceduralRig } from '../../../presentation/ProceduralRig';
import { F_STROKES, strokeCue } from '../combo/strokes';
import { cutFor, FBody, plant } from './fBody';
import { gaitSection, jollyRun, sneak } from './gait';
import { makeF, makeJ } from './look';
import { moveFor } from './moves';
import { flare } from './Sleeve';

const F_LEG = [0.45, 0.43] as const, J_LEG = [0.28, 0.25] as const;
const angle = (pose: Pose, joint: JointName, axis = 0): number => pose.angles[JOINTS.indexOf(joint) * 3 + axis]!;
/** The bottom of a joint's part, above the floor (model size). */
function height(rig: ProceduralRig, joint: JointName, below: number): number {
  rig.root.position.set(0, 0, 0);
  return rig.jointPosition(joint, new Vector3()).y / rig.root.scale.y - below;
}

it('runs jolly: leaning back, fists never swept behind them, feet on the floor', () => {
  const { bounce, squash, lean } = gaitSection.params, tuning = { bounce: bounce.def, squash: squash.def, lean: lean.def }, pose = createPose(), out = { hop: 0, squash: 0 };
  for (const [make, leg] of [[makeF, F_LEG], [makeJ, J_LEG]] as const) {
    const rig = make();
    let highest = 0;
    for (let phase = 0; phase < 2 * Math.PI; phase += 0.1) {
      clearPose(pose);
      jollyRun(pose, { phase, speed: 13, time: 0 }, leg, tuning, out);
      expect(pose.pitch).toBeGreaterThan(0.1);
      for (const side of ['L', 'R'] as const) {
        // Shoulder and elbow together: the fist is always in front.
        expect(angle(pose, `upperArm${side}`) + angle(pose, `foreArm${side}`)).toBeGreaterThan(1);
      }
      expect(out.hop).toBeGreaterThanOrEqual(0);
      highest = Math.max(highest, out.hop);
      rig.apply(pose, 1, 1);
      const foot = Math.min(height(rig, 'footL', 0), height(rig, 'footR', 0));
      expect(Math.abs(foot - (make === makeF ? 0.04 : 0.07))).toBeLessThan(0.14);
    }
    expect(highest).toBeCloseTo(tuning.bounce, 2);
    rig.dispose();
  }
});

it('keeps their hands off the floor in a crouch', () => {
  const pose = createPose();
  for (const [make, leg] of [[makeF, F_LEG], [makeJ, J_LEG]] as const) {
    const rig = make();
    for (const speed of [0, 4]) for (let phase = 0; phase < 6.3; phase += 0.3) {
      clearPose(pose);
      sneak(pose, { phase, speed, time: phase }, leg);
      rig.apply(pose, 1, 1);
      for (const hand of ['handL', 'handR'] as const) expect(height(rig, hand, 0.25)).toBeGreaterThan(0);
    }
    rig.dispose();
  }
});

it('puts a foot where it is told', () => {
  const pose = createPose(), rig = makeF(), foot = new Vector3(), hip = new Vector3();
  for (const [sink, ahead, up] of [[0.2, 0.4, 0], [0.3, -0.45, 0.05], [0, 0.1, 0.3]] as const) {
    clearPose(pose);
    pose.drop = sink;
    plant(pose, 'L', F_LEG, sink, ahead, 0, up);
    rig.apply(pose, 1, 1);
    rig.jointPosition('footL', foot).divideScalar(rig.root.scale.x);
    rig.jointPosition('thighL', hip).divideScalar(rig.root.scale.x);
    expect(hip.z - foot.z).toBeCloseTo(ahead, 2);
    expect(foot.y).toBeCloseTo(0.04 + up, 1);
  }
  rig.dispose();
});

it('gives each stroke a whole body: shoulders, both legs and the free arm all go somewhere', () => {
  const pose = createPose();
  for (const [sword, strokes] of Object.entries(F_STROKES)) strokes.forEach((_, i) => {
    const move = moveFor(strokeCue(sword, i, false)), body = new FBody();
    body.begin(false);
    const range = (joint: JointName, axis = 0): number => {
      let low = Infinity, high = -Infinity;
      for (let q = 0; q <= 2; q += 0.05) {
        clearPose(pose);
        body.lay(pose, move, q, F_LEG, false);
        const a = angle(pose, joint, axis);
        low = Math.min(low, a);
        high = Math.max(high, a);
      }
      return high - low;
    };
    for (const joint of ['upperArmL', 'thighL', 'thighR'] as const) expect(range(joint), `${sword}${i} ${joint}`).toBeGreaterThan(0.4);
    expect(range('chest', 1) + range('spine') + range('chest'), `${sword}${i} torso`).toBeGreaterThan(0.7);
  });
  expect(cutFor(moveFor('grass0'))).not.toBe(cutFor(moveFor('grass1')));
});

it('runs one stroke of a combo into the next without a jump', () => {
  const pose = createPose(), last = createPose(), body = new FBody();
  body.begin(false);
  for (const [i, cue] of ['night0', 'night1', 'night3', 'night4'].entries()) {
    if (i) body.begin(true);
    for (let q = 0; q <= 2; q += 0.02) {
      clearPose(pose);
      body.lay(pose, moveFor(cue), q, F_LEG, false);
      if (i || q > 0) for (let k = 0; k < pose.angles.length; k++) expect(Math.abs(pose.angles[k]! - last.angles[k]!)).toBeLessThan(0.4);
      last.angles.set(pose.angles);
    }
  }
});

it('widens an arm all the way into the fist, never thinner again', () => {
  expect(flare(0)).toBe(0);
  expect(flare(1)).toBe(1);
  for (let t = 0; t < 1; t += 0.05) expect(flare(t + 0.05)).toBeGreaterThan(flare(t));
});
