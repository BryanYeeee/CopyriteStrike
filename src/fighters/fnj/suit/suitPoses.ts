// How the Suit holds itself (§12). Pure: writes into a pose.
import { MathUtils } from 'three';
import { setJoint, type Pose } from '../../../presentation/pose';
import { legs } from '../../../presentation/poses';
import { stance, torso } from '../view/body';
import { SUIT_LEGS } from './suitLook';

/** Both arms up and bent, fists beside the hood. `breath` -1..1. */
export function doubleBiceps(pose: Pose, breath: number): void {
  stance(pose, SUIT_LEGS, 0.16, -0.24, 0.16, -0.24, 0.26);
  torso(pose, 0.05 + 0.03 * breath, 0, 0);
  for (const [side, s] of [['L', -1], ['R', 1]] as const) {
    setJoint(pose, `upperArm${side}`, 0.12, 0, s * (1.62 + 0.05 * breath));
    setJoint(pose, `foreArm${side}`, 0.1, 0, s * (1.85 - 0.07 * breath));
    setJoint(pose, `hand${side}`, 0, 0, s * 0.3);
  }
}

/** The sprinter's victory pose: one arm to the sky, the other drawn back like an archer. */
export function archer(pose: Pose): void {
  stance(pose, SUIT_LEGS, 0.75, -0.75, -0.35, -0.2, 0.24);
  torso(pose, 0.2, 0.25, -0.14);
  setJoint(pose, 'upperArmL', 0.35, 0, -2.35);
  setJoint(pose, 'foreArmL', 0.1);
  setJoint(pose, 'upperArmR', 0.1, 0, 1.75);
  setJoint(pose, 'foreArmR', 2.25);
  setJoint(pose, 'head', 0.25, 0.45, 0);
}

/** A sprinter's run: upright, high knees, arms pumping bent at the elbow. `fast` 0..1. */
export function stride(pose: Pose, phase: number, pace: number, fast: number): void {
  const s = Math.sin(phase), c = Math.cos(phase);
  const swing = pace * MathUtils.lerp(0.75, 1.15, fast), up = pace * MathUtils.lerp(0.18, 0.5, fast);
  const fold = pace * MathUtils.lerp(1.1, 1.75, fast);
  legs(pose, up + swing * s, -0.2 - fold * Math.max(0, c), up - swing * s, -0.2 - fold * Math.max(0, -c), false, 0.06);
  torso(pose, -0.1 - 0.16 * fast, -0.3 * pace * s, 0.05 * s);
  const pump = pace * MathUtils.lerp(0.7, 1.15, fast);
  setJoint(pose, 'upperArmL', -pump * s - 0.1, 0, -0.34);
  setJoint(pose, 'foreArmL', 1.65 + 0.2 * s);
  setJoint(pose, 'upperArmR', pump * s - 0.1, 0, 0.34);
  setJoint(pose, 'foreArmR', 1.65 - 0.2 * s);
  pose.drop = 0.05 * pace;
}

/** On the seat of his pants, still flexing. */
export function skid(pose: Pose): void {
  doubleBiceps(pose, 0);
  legs(pose, 1.5, -0.1, 1.15, -1.3, false, 0.16);
  torso(pose, 0.42, 0, 0);
  pose.drop = 0.5;
}

/** `fall` 0 going up, 1 coming down. */
export function airborne(pose: Pose, fall: number): void {
  legs(pose, MathUtils.lerp(1.25, 0.5, fall), MathUtils.lerp(-1.5, -0.7, fall), MathUtils.lerp(-0.15, 0.2, fall), -0.6, false, 0.14 + 0.14 * fall);
  torso(pose, MathUtils.lerp(-0.12, 0.14, fall), 0, 0);
  for (const [side, s] of [['L', -1], ['R', 1]] as const) {
    setJoint(pose, `upperArm${side}`, MathUtils.lerp(0.7, 0.2, fall), 0, s * MathUtils.lerp(0.55, 1.75, fall));
    setJoint(pose, `foreArm${side}`, MathUtils.lerp(1.6, 0.6, fall));
  }
}
