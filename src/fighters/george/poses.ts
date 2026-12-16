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

export const GEORGE_POSES: Record<string, PoseFn> = {
  ...POSES, run, jump, doubleJump: jump, fall, 'george.hop': hop,
};
