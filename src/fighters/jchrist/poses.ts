// J Christ's poses (docs/j-christ-kit.md §4, §11): the core ones, with his own run and soar.
import { setJoint } from '../../presentation/pose';
import { arms, legs, POSES, type PoseFn } from '../../presentation/poses';

/** Flying: one arm straight up, the other down his side, torso forward about 15°, legs trailing. */
const soar: PoseFn = (pose) => {
  arms(pose, 0.12, 3.0, 0.14, 0.12);
  legs(pose, -0.28, -0.35, -0.3, -0.5, false, 0.04);
  setJoint(pose, 'spine', -0.26);
  setJoint(pose, 'chest', -0.06);
  setJoint(pose, 'head', 0.1);
};

/** Falling: the arms ease out and the hem billows. */
const fall: PoseFn = (pose, { time }) => {
  const sway = Math.sin(time * 5) * 0.08;
  arms(pose, 0.15 + sway, 0.15 - sway, 1.0, 0.3);
  legs(pose, 0.15, -0.3, -0.05, -0.2, false, 0.12);
  setJoint(pose, 'spine', 0.04);
  setJoint(pose, 'head', -0.08);
};

/** An easy stride: a straight back, arms low and loose. */
const run: PoseFn = (pose, input) => {
  POSES.run(pose, input);
  const a = Math.min(1, input.speed / 7.5);
  setJoint(pose, 'spine', -0.1 * a, 0.06 * a * Math.sin(input.phase));
  setJoint(pose, 'head', 0.06 * a);
};

/** A lean sprint: forward, arms swung back, not the ninja tuck. */
const sprint: PoseFn = (pose, input) => {
  POSES.sprint(pose, input);
  setJoint(pose, 'spine', -0.3);
  setJoint(pose, 'chest', -0.1);
  setJoint(pose, 'neck', 0.2);
  setJoint(pose, 'head', 0.15);
};

/** Ascend, gathering: knees bend, arms sweep down and back. */
const ascendGather: PoseFn = (pose, { progress = 0 }) => {
  const k = progress;
  legs(pose, 1.0 * k, -1.6 * k, 1.0 * k, -1.6 * k, false, 0.05);
  arms(pose, -0.7 * k, -0.7 * k, 0.3, 0.2);
  setJoint(pose, 'spine', -0.3 * k);
  setJoint(pose, 'head', 0.1 * k);
  pose.drop = 0.18 * k;
};

/** The Y: both arms up and out, head back, legs together. */
const ascendY: PoseFn = (pose) => {
  arms(pose, 2.7, 2.7, 1.05, 0.1);
  legs(pose, -0.08, -0.1, -0.08, -0.15, false, 0.03);
  setJoint(pose, 'spine', 0.1);
  setJoint(pose, 'chest', 0.1);
  setJoint(pose, 'neck', -0.25);
  setJoint(pose, 'head', -0.3);
};

/** Recovery: the arms come down into a fall. */
const ascendRecover: PoseFn = (pose, input) => {
  const k = input.progress ?? 0;
  const down = Math.min(1, k * 1.5);
  arms(pose, 2.7 * (1 - down) + 0.15 * down, 2.7 * (1 - down) + 0.15 * down, 1.05, 0.2 + 0.1 * down);
  legs(pose, -0.08 + 0.23 * k, -0.1 - 0.2 * k, -0.08 - 0.0 * k, -0.15 - 0.05 * k, false, 0.03 + 0.09 * k);
  setJoint(pose, 'spine', 0.1 - 0.06 * k);
  setJoint(pose, 'head', -0.3 + 0.22 * k);
};

/** The windmill: the body tilted back about 70°, legs in a V, the book arm out, the flask tucked. */
const breakdance: PoseFn = (pose, { time }) => {
  pose.pitch = 1.22;
  pose.drop = 0.5;
  legs(pose, 1.3, -0.2, 1.3, -0.2, false, 0.75);
  arms(pose, 0.9, 0.2, 1.1, 0.2);
  setJoint(pose, 'upperArmR', 0.2, 0, 0.3);
  setJoint(pose, 'foreArmR', 1.5);
  setJoint(pose, 'head', 0.4 + 0.05 * Math.sin(time * 14));
};

/** Getting up: from the windmill back toward standing. */
const breakdanceUp: PoseFn = (pose, input) => {
  const k = input.progress ?? 0;
  breakdance(pose, input);
  pose.pitch *= 1 - k;
  pose.drop *= 1 - k;
};

/** Riding: side-on, knees soft, arms loose. */
const surfStance: PoseFn = (pose, { time, speed }) => {
  const sway = Math.sin(time * 1.6) * 0.06;
  const crouch = 0.45 + Math.min(0.2, speed * 0.01);
  legs(pose, crouch + sway, -crouch * 1.5, crouch - sway * 0.5, -crouch * 1.3, false, 0.14);
  arms(pose, 0.35 + sway, -0.2 - sway, 0.75, 0.35);
  setJoint(pose, 'spine', 0.12, 0.15);
  setJoint(pose, 'head', -0.05, -0.2);
  pose.drop = 0.1;
};

export const JCHRIST_POSES: Record<string, PoseFn> = {
  ...POSES, run, sprint, jump: soar, doubleJump: soar, fall,
  'jchrist.ascendGather': ascendGather,
  'jchrist.ascendY': ascendY,
  'jchrist.ascendRecover': ascendRecover,
  'jchrist.surfStance': surfStance,
  'jchrist.breakdance': breakdance,
  'jchrist.breakdanceUp': breakdanceUp,
};
