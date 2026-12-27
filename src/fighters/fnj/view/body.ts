// Whole-body posing F and J share: planted legs, and which joints a strike takes over.
import { MathUtils } from 'three';
import { setJoint, type JointName, type Pose } from '../../../presentation/pose';
import { legs } from '../../../presentation/poses';

export const TORSO: readonly JointName[] = ['hips', 'spine', 'chest', 'neck', 'head'];
export const LEGS: readonly JointName[] = ['thighL', 'shinL', 'footL', 'thighR', 'shinR', 'footR'];

/** Thigh and shin (m, model size). */
export type LegLengths = readonly [thigh: number, shin: number];

/** Feet flat, sinking just enough that the longer leg stands on the floor. */
export function stance(
  pose: Pose, [upper, lower]: LegLengths, thighL: number, shinL: number, thighR: number, shinR: number, spread: number,
): void {
  legs(pose, thighL, shinL, thighR, shinR, true, spread);
  const left = upper * Math.cos(thighL) + lower * Math.cos(thighL + shinL);
  const right = upper * Math.cos(thighR) + lower * Math.cos(thighR + shinR);
  pose.drop = upper + lower - Math.max(left, right);
}

/** Turns the torso by `twist` and folds it by `bend`, with the eyes kept on the target. */
export function torso(pose: Pose, bend: number, twist: number, roll: number): void {
  setJoint(pose, 'hips', 0, twist * 0.2);
  setJoint(pose, 'spine', bend * 0.55, twist * 0.35, roll);
  setJoint(pose, 'chest', bend * 0.45, twist * 0.35, roll * 0.5);
  setJoint(pose, 'neck', 0, -twist * 0.35);
  setJoint(pose, 'head', -bend * 0.55, -twist * 0.4, -roll);
}

/** One channel through keys `[q, value]`, eased between them. */
export type Track = readonly (readonly [q: number, value: number])[];
export function follow(track: Track | undefined, q: number): number {
  if (!track) return 0;
  for (let i = 1; i < track.length; i++) {
    const a = track[i - 1]!, b = track[i]!;
    if (q <= b[0]) return MathUtils.lerp(a[1], b[1], MathUtils.smoothstep(q, a[0], b[0]));
  }
  return track[track.length - 1]![1];
}
