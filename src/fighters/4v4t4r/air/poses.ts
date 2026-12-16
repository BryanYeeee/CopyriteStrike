import type { ActionDef } from '../../../presentation/ActionLayer';
import { clearPose, setJoint, type Pose } from '../../../presentation/pose';
import { arms, legs, POSES, type PoseInput } from '../../../presentation/poses';

/** The scooter's radius at model size; she sits on top of it. */
export const SCOOTER_RADIUS = 1;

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

/** Forward lean of the superman flight: up to 70° when fast and level, upright when rising. */
export function jetLean(velocity: { x: number; y: number; z: number }): number {
  const flat = Math.hypot(velocity.x, velocity.z);
  if (flat < 0.01) return 0;
  return 1.22 * Math.min(1, flat / 16) * flat / (flat + 0.6 * Math.max(0, velocity.y));
}

/** Superman: arms straight past the head, left leg trailing straight, right knee bent. */
export function jetPose(pose: Pose, lean: number): void {
  clearPose(pose);
  pose.pitch = -lean;
  setJoint(pose, 'neck', lean * 0.35);
  setJoint(pose, 'head', lean * 0.35);
  arms(pose, 3, 3, 0.14, 0.05);
  setJoint(pose, 'thighL', -0.1, 0, -0.06);
  setJoint(pose, 'footL', -0.5);
  setJoint(pose, 'thighR', 0.05, 0, 0.06);
  setJoint(pose, 'shinR', -1.57);
  setJoint(pose, 'footR', -0.4);
}

/** Springing off the air ball, both palms shoving it forward and down. */
export const ballPush: ActionDef = {
  mask: 'upper', blendIn: 0.02, blendOut: 0.14,
  pose(pose, t) {
    const reach = Math.sin(Math.min(1, t * 3) * Math.PI / 2);
    setJoint(pose, 'spine', -0.15 - 0.2 * reach);
    setJoint(pose, 'head', 0.25 * reach);
    arms(pose, 0.55 + 0.35 * reach, 0.55 + 0.35 * reach, 0.16, 1.3 * (1 - reach));
    setJoint(pose, 'handL', 0.9 * reach);
    setJoint(pose, 'handR', 0.9 * reach);
  },
};

/** Bagua guard: weight back, the fan out at eye height, the rear palm under its elbow. */
export function airIdle(pose: Pose, { time }: PoseInput): void {
  clearPose(pose);
  const sway = Math.sin(time * Math.PI * 2 / 3); // as if circle-walking in place
  pose.drop = 0.09;
  legs(pose, 0.15, -0.8, 0.6, -0.55, true, 0.08);
  setJoint(pose, 'footR', -0.05, 0.45); // front toes turned in
  setJoint(pose, 'spine', -0.08, -0.4 + 0.13 * sway);
  setJoint(pose, 'head', 0.06, 0.4 - 0.13 * sway);
  setJoint(pose, 'upperArmR', 1.7, 0, -0.35);
  setJoint(pose, 'foreArmR', 0.2);
  setJoint(pose, 'upperArmL', 0.75, 0, 0.55);
  setJoint(pose, 'foreArmL', 1.05);
}

/** The bounding run with the palms held in guard; `bank` leans her into a turn. */
export function airRun(pose: Pose, input: PoseInput, bank = 0): void {
  clearPose(pose);
  POSES.run(pose, input);
  const bob = Math.sin(input.phase * 2) * 0.08;
  setJoint(pose, 'spine', -0.14, -0.2, bank);
  setJoint(pose, 'head', 0.12, 0.2);
  setJoint(pose, 'upperArmR', 1.45 + bob, 0, -0.15);
  setJoint(pose, 'foreArmR', 0.25);
  setJoint(pose, 'upperArmL', 0.7 - bob, 0, 0.5);
  setJoint(pose, 'foreArmL', 1.1);
}
