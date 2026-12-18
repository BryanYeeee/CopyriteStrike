// J Christ's poses (docs/j-christ-kit.md §4, §11): the core ones, with his own run and soar.
import { setJoint, type Pose } from '../../presentation/pose';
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

/** Lead the rise with one knee and the opposite hand, then ease into the fall. */
function rise(pose: Pose, recovery: number): void {
  const lift = 1 - recovery;
  const reach = Math.max(0, 1 - recovery * 1.5);
  setJoint(pose, 'upperArmL', 0.15 + 2.2 * reach, 0, -1.05);
  setJoint(pose, 'upperArmR', 0.15 + 2.55 * reach, 0, 1.05 - 0.29 * reach);
  setJoint(pose, 'foreArmL', 0.3 - 0.2 * reach);
  setJoint(pose, 'foreArmR', 0.3 - 0.2 * reach);
  legs(pose, 0.15 + 0.56 * lift, -0.3 - 0.65 * lift, -0.05 - 0.14 * lift,
    -0.2 - 0.06 * lift, false, 0.12 - 0.09 * lift);
  setJoint(pose, 'footL', 0.2 - 0.36 * lift);
  setJoint(pose, 'footR', 0.2 - 0.3 * lift);
  setJoint(pose, 'spine', 0.04 + 0.06 * lift);
  setJoint(pose, 'chest', 0.1 * lift);
  setJoint(pose, 'head', -0.08 + 0.12 * lift);
}

const ascendY: PoseFn = (pose) => rise(pose, 0);
const ascendRecover: PoseFn = (pose, { progress = 0 }) => rise(pose, progress);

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

/** Prayer: palms together at the sternum, elbows near his sides, head bowed (§4.1). */
export function prayerUpper(pose: Pose, time: number): void {
  const breath = Math.sin(time * Math.PI * 0.5) * 0.02; // one slow breath every 4 s
  // Hands up near the collarbone rather than reaching out in front.
  setJoint(pose, 'upperArmL', 0.65, 0, 0.9);
  setJoint(pose, 'upperArmR', 0.65, 0, -0.9);
  setJoint(pose, 'foreArmL', 1.5, 0.2, 0);
  setJoint(pose, 'foreArmR', 1.5, -0.2, 0);
  setJoint(pose, 'chest', -0.03 + breath);
  setJoint(pose, 'head', -0.25 - breath);
}

/** Standing in prayer. */
const prayer: PoseFn = (pose, { time }) => {
  POSES.idle(pose, { phase: 0, speed: 0, time });
  prayerUpper(pose, time);
};

/** Crouching in prayer: the core crouch legs under the same arms and head. */
const prayerCrouch: PoseFn = (pose, input) => {
  POSES.crouch(pose, input);
  prayerUpper(pose, input.time);
  // The body is folded forward, so the hands rise to the face instead of sinking into his thighs.
  setJoint(pose, 'upperArmL', 1.5, 0, 0.8);
  setJoint(pose, 'upperArmR', 1.5, 0, -0.8);
  setJoint(pose, 'foreArmL', 1.5, 1.4, 0);
  setJoint(pose, 'foreArmR', 1.5, -1.4, 0);
};

/** Riding the nimbus at a sprint: feet together, arms open in welcome (§4.2). */
function ride(pose: Pose, spread: number, lean: number, time: number): void {
  legs(pose, 0.06, -0.14, 0.06, -0.14, true, 0.015);
  setJoint(pose, 'upperArmL', 0, 0, -spread);
  setJoint(pose, 'upperArmR', 0, 0, spread);
  setJoint(pose, 'foreArmL', 0.35);
  setJoint(pose, 'foreArmR', 0.35);
  setJoint(pose, 'handL', -0.5);
  setJoint(pose, 'handR', -0.5);
  setJoint(pose, 'spine', -lean);
  setJoint(pose, 'head', 0.05 + lean * 0.6);
  pose.drop = 0.02 + 0.01 * Math.sin(time * 3);
}

const NIMBUS_SPREAD = Math.PI / 2 - 0.26; // 15° below horizontal
const rideSprint: PoseFn = (pose, { time }) => ride(pose, NIMBUS_SPREAD + 0.17, 0.17, time);

export const JCHRIST_POSES: Record<string, PoseFn> = {
  ...POSES, idle: prayer, crouch: prayerCrouch, run, sprint, jump: soar, doubleJump: soar, fall,
  'jchrist.ascendGather': ascendGather,
  'jchrist.ascendY': ascendY,
  'jchrist.ascendRecover': ascendRecover,
  'jchrist.surfStance': surfStance,
  'jchrist.rideSprint': rideSprint,
  'jchrist.breakdance': breakdance,
  'jchrist.breakdanceUp': breakdanceUp,
};
