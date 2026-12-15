// A pose: one rotation per joint, plus how far the body sinks and leans. Presentation only.

export const JOINTS = [
  'hips', 'spine', 'chest', 'neck', 'head',
  'upperArmL', 'foreArmL', 'handL', 'upperArmR', 'foreArmR', 'handR',
  'thighL', 'shinL', 'footL', 'thighR', 'shinR', 'footR',
  'scarf1', 'scarf2', 'scarf3',
] as const;

export type JointName = (typeof JOINTS)[number];

/** What an upper-body one-shot takes over. */
export const UPPER_BODY: readonly JointName[] = JOINTS.slice(1, 11);

export interface Pose {
  /** XYZ Euler angles per joint, in JOINTS order. +x swings a hanging limb forward. */
  readonly angles: Float32Array;
  /** How far the body sinks (m, at model size). */
  drop: number;
  /** Whole-body pitch (rad); positive leans back. */
  pitch: number;
}

export function createPose(): Pose {
  return { angles: new Float32Array(JOINTS.length * 3), drop: 0, pitch: 0 };
}

export function clearPose(pose: Pose): void {
  pose.angles.fill(0);
  pose.drop = 0;
  pose.pitch = 0;
}

export function setJoint(pose: Pose, joint: JointName, x: number, y = 0, z = 0): void {
  const i = JOINTS.indexOf(joint) * 3;
  pose.angles[i] = x;
  pose.angles[i + 1] = y;
  pose.angles[i + 2] = z;
}

export function addJoint(pose: Pose, joint: JointName, x: number): void {
  const i = JOINTS.indexOf(joint) * 3;
  pose.angles[i] = pose.angles[i]! + x;
}

/** Moves `pose` toward `over` by `weight`, for the given joints or all of them. */
export function blendPose(
  pose: Pose, over: Pose, weight: number, joints: readonly JointName[] = JOINTS,
): void {
  for (const joint of joints) {
    const i = JOINTS.indexOf(joint) * 3;
    for (let k = i; k < i + 3; k++) pose.angles[k]! += (over.angles[k]! - pose.angles[k]!) * weight;
  }
  if (joints !== JOINTS) return;
  pose.drop += (over.drop - pose.drop) * weight;
  pose.pitch += (over.pitch - pose.pitch) * weight;
}
