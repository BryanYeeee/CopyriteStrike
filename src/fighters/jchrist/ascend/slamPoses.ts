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

export const SLAM_POSES: Record<string, PoseFn> = {
  'jchrist.swordDive': superman,
  'jchrist.swordSlamHang': hang,
  'jchrist.swordSlamDive': dive,
  'jchrist.swordSlamKneel': kneel,
};
