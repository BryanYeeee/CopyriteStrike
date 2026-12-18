// The Holy Slam's body poses (docs/characters/j-christ.md §9.6): the overhead charge, the dive and
// the kneel. The sword's own hands come from the sword poses.
import { setJoint } from '../../../presentation/pose';
import { arms, legs, type PoseFn } from '../../../presentation/poses';

/** The hang: back arched, knees bent, the shins trailing. */
const hang: PoseFn = (pose) => {
  arms(pose, 2.7, 2.7, 0.2, 0.9);
  legs(pose, 0.2, -1.25, 0.1, -1.1, false, 0.08);
  setJoint(pose, 'spine', 0.35);
  setJoint(pose, 'head', -0.25);
  pose.pitch = 0.2;
};

/** The dive: head down, legs trailing together, the sword held point-down in front. */
const dive: PoseFn = (pose) => {
  arms(pose, 1.3, 1.3, 0.1, 0.5);
  legs(pose, -0.35, -0.2, -0.3, -0.25, false, 0.02);
  setJoint(pose, 'spine', -0.35);
  setJoint(pose, 'head', 0.3);
  pose.pitch = -0.25;
};

/** The kneel: front foot planted, the back knee near the ground, head bowed. */
const kneel: PoseFn = (pose) => {
  arms(pose, 0.7, 0.7, 0.1, 0.9);
  legs(pose, 1.35, -1.45, -0.55, -1.5, false, 0.1);
  setJoint(pose, 'spine', -0.45);
  setJoint(pose, 'chest', -0.2);
  setJoint(pose, 'head', 0.5);
  pose.drop = 0.5;
};

/** The superman dive: body flat, both arms forward, legs together. */
const superman: PoseFn = (pose) => {
  arms(pose, 3.0, 3.0, 0.08, 0.05);
  legs(pose, 0.05, -0.1, 0.05, -0.1, false, 0.01);
  setJoint(pose, 'spine', -0.1);
  setJoint(pose, 'head', 0.7);
  pose.pitch = -1.35;
  pose.drop = 0.2;
};

/** The strike's dive: the sword raised overhead, body leaning into it. */
const strikeDive: PoseFn = (pose) => {
  arms(pose, 2.8, 2.8, 0.15, 0.5);
  legs(pose, 0.3, -0.5, -0.2, -0.4, false, 0.1);
  setJoint(pose, 'spine', -0.2);
  setJoint(pose, 'head', 0.1);
  pose.pitch = -0.2;
};

/** The strike's landing, like the ground combo's third stroke: both knees deep, the body pitched over the blow. */
const strikeLand: PoseFn = (pose) => {
  arms(pose, 1.2, 1.2, 0.15, 0.4);
  legs(pose, 1.0, -1.7, 0.8, -1.5, false, 0.2);
  setJoint(pose, 'spine', -0.5);
  setJoint(pose, 'chest', -0.2);
  setJoint(pose, 'head', 0.3);
  pose.drop = 0.4;
};

const smooth = (t: number) => t * t * (3 - 2 * t);

/**
 * Chucking a really heavy spear: weight back onto the rear leg, the body coiled and leaning away,
 * the throwing arm cocked far behind and the other pointing at the target; then it all comes forward.
 */
const spearWindup: PoseFn = (pose, { progress = 0 }) => {
  const k = smooth(Math.min(1, progress / 0.8));
  arms(pose, 1.5 * k, -1.6 * k, 0.35, 0.5);
  legs(pose, 0.2 + 0.5 * k, -0.2 - 0.9 * k, -0.2 - 0.6 * k, -0.3 - 0.8 * k, false, 0.1 + 0.12 * k);
  setJoint(pose, 'spine', 0.05, -0.55 * k);
  setJoint(pose, 'chest', 0.1 * k, -0.45 * k);
  setJoint(pose, 'head', -0.1 * k, 0.5 * k);
  pose.pitch = 0.45 * k;
  pose.drop = 0.3 * k;
};

/** The crouch before the dive: coiled low, the arms swept back, all of it ready to fire. */
const diveCharge: PoseFn = (pose, { progress = 0 }) => {
  const k = smooth(progress);
  arms(pose, -1.0 * k, -1.0 * k, 0.5, 0.2);
  legs(pose, 1.2 * k, -1.9 * k, 1.1 * k, -1.8 * k, false, 0.05);
  setJoint(pose, 'spine', -0.7 * k);
  setJoint(pose, 'head', 0.4 * k);
  pose.pitch = -0.15 * k;
  pose.drop = 0.45 * k;
};

export const SLAM_POSES: Record<string, PoseFn> = {
  'jchrist.swordStrikeDive': strikeDive,
  'jchrist.swordStrikeLand': strikeLand,
  'jchrist.swordSpearWindup': spearWindup,
  'jchrist.swordDiveCharge': diveCharge,
  'jchrist.swordDive': superman,
  'jchrist.swordSlamHang': hang,
  'jchrist.swordSlamDive': dive,
  'jchrist.swordSlamKneel': kneel,
};
