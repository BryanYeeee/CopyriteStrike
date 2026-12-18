// The windmill and the air spin as poses (docs/characters/j-christ.md §7.1, §7.2). Pure.
// One cycle per revolution of the spin angle:
//   0–35 %  on his back, hips lifted, legs in a wide V
//   35–50 % rolling over the near shoulder
//   50–75 % chest down, the near hand pushing off the floor
//   75–100 % over the other shoulder, back again
// The body's roll about its own spine follows that cycle (`windmillRoll`); the legs' circle is the
// rig's `tilt`, driven by the same angle, so the legs go round where the pages are thrown.
import { Quaternion, Vector3 } from 'three';
import { setJoint, type Pose } from '../../../presentation/pose';
import { arms, legs, type PoseFn } from '../../../presentation/poses';

const TAU = Math.PI * 2;
/** How far back he lies on the floor (rad): about 70°. */
export const LIE_BACK = 1.22;
/** Less when he is on his chest, hips high (rad). */
const LIE_CHEST = 0.95;

const X_AXIS = new Vector3(1, 0, 0);
const Y_AXIS = new Vector3(0, 1, 0);
const _roll = new Quaternion();
const _pitch = new Quaternion();

const smooth = (k: number): number => {
  const x = Math.min(1, Math.max(0, k));
  return x * x * (3 - 2 * x);
};

/** Turns through the cycle, 0..1 (wrapped). */
export const cycleOf = (angle: number): number => ((angle / TAU) % 1 + 1) % 1;

/** Roll about his spine through the cycle: 0 on his back, π on his chest, 2π back again. Never goes backwards. */
export function windmillRoll(cycle: number): number {
  if (cycle < 0.35) return 0;
  if (cycle < 0.5) return Math.PI * smooth((cycle - 0.35) / 0.15);
  if (cycle < 0.75) return Math.PI;
  return Math.PI + Math.PI * smooth((cycle - 0.75) / 0.25);
}

/** 0 on his back, 1 on his chest. */
export const chestness = (roll: number): number => (1 - Math.cos(roll)) / 2;

/**
 * The body's attitude for a cycle: lean back about X, after rolling about his own spine.
 * `blend` 0..1 eases it in and out (entering, getting up, the air spin).
 */
export function windmillAttitude(cycle: number, blend: number, out: Quaternion): Quaternion {
  const roll = windmillRoll(cycle);
  const wrapped = blend >= 1 ? roll : (roll > Math.PI ? roll - TAU : roll) * blend;
  const lean = (LIE_BACK + (LIE_CHEST - LIE_BACK) * chestness(roll)) * blend;
  return out.copy(_pitch.setFromAxisAngle(X_AXIS, lean)).multiply(_roll.setFromAxisAngle(Y_AXIS, wrapped));
}

/** The floor windmill. `cycle` is 0..1; `bookOut` frees his left hand for the pushes. */
export function windmillPose(pose: Pose, cycle: number, time: number, bookOut: boolean): void {
  const roll = windmillRoll(cycle);
  const chest = chestness(roll);
  // The near hand pushes while he is over on his chest, at the middle of that stretch.
  const push = smooth((cycle - 0.45) / 0.1) * (1 - smooth((cycle - 0.7) / 0.1));
  pose.pitch = 0; // the lean is the rig's spin, so it can roll
  pose.drop = 0.5 - 0.2 * chest;
  // Back: legs in a wide V. Chest: hips high, the legs whipping round behind.
  legs(pose, 1.3 - 0.5 * chest, -0.2, 1.3 - 0.5 * chest, -0.2, false, 0.75 - 0.35 * chest);
  // Left forearm holds the book open against his chest, or pushes when it is out.
  arms(pose, 0.9, 0.2, 1.1, 0.2);
  setJoint(pose, 'upperArmR', 0.2 + 1.5 * push, 0, 0.3);
  setJoint(pose, 'foreArmR', 1.5 - 1.3 * push);
  if (bookOut) {
    setJoint(pose, 'upperArmL', 0.2 + 1.5 * push, 0, -0.3);
    setJoint(pose, 'foreArmL', 1.5 - 1.3 * push);
  } else {
    setJoint(pose, 'upperArmL', 0.5, 0, -0.15);
    setJoint(pose, 'foreArmL', 1.7);
  }
  setJoint(pose, 'head', 0.4 + 0.05 * Math.sin(time * 14)); // tucked to the chest
}

/** The T-pose of the air spin: arms straight out, legs together and straight. */
export const breakdanceAir: PoseFn = (pose) => {
  pose.pitch = 0;
  pose.drop = 0;
  legs(pose, 0, 0, 0, 0, false, 0.02);
  arms(pose, 0, 0, Math.PI / 2 - 0.04, 0);
  setJoint(pose, 'head', 0);
};

export const WINDMILL_POSES: Record<string, PoseFn> = {
  'jchrist.breakdance': (pose, input) => windmillPose(pose, input.cycle ?? 0, input.time, input.bookOut === true),
  'jchrist.breakdanceUp': (pose, input) => {
    windmillPose(pose, input.cycle ?? 0, input.time, input.bookOut === true);
    pose.drop *= 1 - (input.progress ?? 0);
  },
  'jchrist.breakdanceAir': breakdanceAir,
};
