import type { ActionDef } from '../../presentation/ActionLayer';
import { clearPose, setJoint, type Pose } from '../../presentation/pose';
import { arms, legs } from '../../presentation/poses';

/** Knees out, ankles folded across the front of the air ball. */
export function airSeat(pose: Pose, time: number): void {
  clearPose(pose);
  const sway = Math.sin(time * 4);
  pose.drop = -0.105 - 0.012 * sway;
  setJoint(pose, 'spine', -0.13 + 0.025 * sway);
  setJoint(pose, 'head', 0.1);
  arms(pose, 0.06, 0.06, 0.47 + sway * 0.035, 1.12);
  setJoint(pose, 'thighL', 1.91, 0, -0.67);
  setJoint(pose, 'thighR', 1.78, 0, 0.67);
  setJoint(pose, 'shinL', 0.38, 0, 2.23);
  setJoint(pose, 'shinR', 0.16, 0, -2.23);
}

/** Hang from the front spar with the chest forward and legs trailing. */
export function flightPitch(velocity: { x: number; y: number; z: number }): number {
  const forward = Math.max(12, Math.hypot(velocity.x, velocity.z));
  return Math.atan2(velocity.y, forward);
}

export function glidePose(pose: Pose, time: number, pitch = 0): void {
  clearPose(pose);
  const sway = Math.sin(time * 3) * 0.07;
  pose.pitch = -1.19 + pitch;
  setJoint(pose, 'neck', 0.49);
  setJoint(pose, 'head', 0.48);
  arms(pose, 0.89, 0.89, 2.36, -0.1);
  legs(pose, -0.09 + sway, -0.46, -0.22 - sway, -0.64, false, 0.19);
}

export function windPalm(pose: Pose): void {
  setJoint(pose, 'spine', -0.16, 0.18);
  setJoint(pose, 'head', 0.14, -0.18);
  setJoint(pose, 'upperArmR', 1.64, -0.16, 0.12);
  setJoint(pose, 'foreArmR', 0.12);
  setJoint(pose, 'upperArmL', -0.38, 0, -0.78);
  setJoint(pose, 'foreArmL', 0.54);
}

export const windStrike: ActionDef = {
  mask: 'upper', blendIn: 0.025, blendOut: 0.15, pose: windPalm,
};
