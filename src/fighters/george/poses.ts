// George's poses (docs/characters/george-pig.md §4, §14): the core ones with his own waddle,
// jump and hop. Joint angles are art, not tuning.
import { setJoint } from '../../presentation/pose';
import { arms, legs, POSES, type PoseFn } from '../../presentation/poses';

/** A short, wide, bobbing walk: small steps and a belly that rolls with them. */
const run: PoseFn = (pose, input) => {
  POSES.run(pose, input);
  const a = Math.min(1, input.speed / 6.5);
  const s = Math.sin(input.phase);
  setJoint(pose, 'spine', -0.08 * a, 0.18 * a * s, 0.1 * a * s);
  setJoint(pose, 'chest', 0, 0, -0.08 * a * s);
  setJoint(pose, 'hips', 0, 0, 0.1 * a * s);
  pose.drop = 0.07 * a * Math.abs(s);
};

/** Up on a belly slap: arms flung high, short legs tucked. The air jump uses it too: no flips. */
const jump: PoseFn = (pose) => {
  legs(pose, 0.9, -1.3, 0.5, -1.0, false, 0.05);
  arms(pose, 2.6, 2.6, 0.5, 0.3);
  setJoint(pose, 'spine', -0.08);
  setJoint(pose, 'head', -0.1);
};

const fall: PoseFn = (pose, { time }) => {
  const kick = Math.sin(time * 14) * 0.35;
  arms(pose, 2.7, 2.7, 0.45, 0.25);
  legs(pose, 0.3 + kick, -0.8, 0.3 - kick, -0.8, false, 0.1);
  setJoint(pose, 'spine', 0.05);
};

/** One hop of the bunny-hop run: feet together, tucking at the top. `progress` is the hop's phase. */
const hop: PoseFn = (pose, { progress = 0 }) => {
  const air = 4 * progress * (1 - progress);
  legs(pose, 0.35 + 0.9 * air, -0.5 - 1.0 * air, 0.35 + 0.9 * air, -0.5 - 1.0 * air, false, 0.02);
  arms(pose, 0.4 + 1.3 * air, 0.4 + 1.3 * air, 0.3, 0.6);
  setJoint(pose, 'spine', -0.3 + 0.1 * air);
  setJoint(pose, 'chest', -0.1);
  setJoint(pose, 'head', 0.2);
  pose.drop = 0.12 * (1 - air);
};

/** The dash: a backflip, a belly squash, a head-first tackle, then arms out. */
const dash: PoseFn = (pose, { progress = 0 }) => {
  if (progress < 0.3) {
    const k = progress / 0.3;
    const curl = Math.sin(Math.PI * Math.min(1, k * 1.25));
    legs(pose, 1.2 * curl, -1.4 * curl, 1.2 * curl, -1.4 * curl, false, 0.02);
    arms(pose, 1.8 * curl, 1.8 * curl, 0.3, 0.8);
    setJoint(pose, 'spine', 0.4 * curl);
    setJoint(pose, 'hips', -k * Math.PI * 2, 0, 0);
    pose.drop = 0.15 * Math.max(0, (k - 0.75) * 4);
  } else if (progress < 0.8) {
    legs(pose, -0.3, -0.1, -0.3, -0.1, false, 0.01);
    arms(pose, 3.0, 3.0, 0.1, 0.1);
    setJoint(pose, 'spine', 1.2);
    setJoint(pose, 'head', -0.5);
  } else {
    arms(pose, 0.3, 0.3, 1.0, 1.0);
    legs(pose, 0.3, -0.5, 0.3, -0.5, false, 0.1);
  }
};

/** Breathing belly, a slow look around, and now and then a stir of the bucket with the shovel. */
const idle: PoseFn = (pose, input) => {
  POSES.idle(pose, input);
  const t = input.time;
  setJoint(pose, 'spine', 0.02 * Math.sin(t * 2.2), 0, 0);
  setJoint(pose, 'chest', 0.03 * Math.sin(t * 2.2 + 0.6), 0, 0);
  setJoint(pose, 'head', 0.035, 0.45 * Math.sin(t * 0.55) * Math.max(0, Math.sin(t * 0.18)), 0);
  arms(pose, 0.15, 0.15, 0.27 + 0.04 * Math.sin(t * 2), 0.12);
  setJoint(pose, 'handL', -0.15, 0, 0.27);
  setJoint(pose, 'handR', 0, 0, -0.14);
  // Every few seconds the right arm stirs.
  const stir = Math.max(0, Math.sin(t * 0.9 - 1.2)) ** 6;
  if (stir > 0.01) {
    setJoint(pose, 'upperArmR', 0.9 * stir, 0, 0.27 - 0.15 * stir);
    setJoint(pose, 'handR', 0, 0, -0.14 * (1 - stir));
    setJoint(pose, 'foreArmR', (0.9 + 0.25 * Math.sin(t * 9)) * stir);
  }
};

/** A head-first belly slide: flat out, arms ahead, legs trailing. */
const slide: PoseFn = (pose) => {
  arms(pose, 2.9, 2.9, 0.7, 0.1);
  legs(pose, -0.2, -0.1, -0.2, -0.1, false, 0.05);
  setJoint(pose, 'head', 1.13);
  pose.pitch = -1.5;
  pose.drop = 0.6;
};

const crouch: PoseFn = (pose, input) => {
  POSES.crouch(pose, input);
  pose.drop = 0.56;
};

export const GEORGE_POSES: Record<string, PoseFn> = {
  ...POSES, idle, crouch, slide, run, jump, doubleJump: jump, fall, 'george.hop': hop, 'george.dash': dash,
};
