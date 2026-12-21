// The dodge shapes and how the body turns through them (docs/characters/m-man.md §6.5).
import { Quaternion, Vector3 } from 'three';
import type { MotorSnapshot } from '../../../movement/types';
import { clearPose, setJoint, type Pose } from '../../../presentation/pose';
import type { CapeMoment } from '../cape';
import { DODGE } from './DodgeState';

const RIGHT = new Vector3(1, 0, 0);
const BACK = new Vector3(0, 0, 1);
const SLIP_LEAN = 0.6;

/** A tight front somersault, knees hugged to his chest. */
function tuck(pose: Pose): void {
  for (const [side, s] of [['L', -1], ['R', 1]] as const) {
    setJoint(pose, `thigh${side}`, 2.1, 0, s * 0.05);
    setJoint(pose, `shin${side}`, -2.35);
    setJoint(pose, `foot${side}`, -0.5);
    setJoint(pose, `upperArm${side}`, 1.15, 0, s * 0.18);
    setJoint(pose, `foreArm${side}`, 1.1, 0, -s * 0.75);
  }
  setJoint(pose, 'spine', -0.6);
  setJoint(pose, 'chest', -0.35);
  setJoint(pose, 'neck', -0.35);
}

/** Arms across the chest, legs together and straight: a barrel. */
function barrel(pose: Pose): void {
  setJoint(pose, 'upperArmL', 0.5, 0, -0.1);
  setJoint(pose, 'foreArmL', 0.5, 0, 1.75);
  setJoint(pose, 'upperArmR', 0.38, 0, 0.1);
  setJoint(pose, 'foreArmR', 0.62, 0, -1.75);
  for (const side of ['L', 'R'] as const) setJoint(pose, `foot${side}`, -0.8);
}

/** A side slip: lead shoulder first, fist on that hip, the other arm and both legs trailing. */
function slip(pose: Pose, side: number): void {
  const lead = side > 0 ? 'R' : 'L';
  const trail = side > 0 ? 'L' : 'R';
  setJoint(pose, `upperArm${lead}`, 0.04, 0, side * 0.67);
  setJoint(pose, `foreArm${lead}`, 0.08, -side * 0.36, -side * 1.57);
  setJoint(pose, `upperArm${trail}`, -0.25, 0, -side * 1.15);
  setJoint(pose, `foreArm${trail}`, 0.2);
  setJoint(pose, `thigh${lead}`, 0.75, 0, -side * 0.12);
  setJoint(pose, `shin${lead}`, -1.35);
  setJoint(pose, `foot${lead}`, -0.6);
  setJoint(pose, `thigh${trail}`, 0.05, 0, -side * 0.3);
  setJoint(pose, `shin${trail}`, -0.1);
  setJoint(pose, `foot${trail}`, -0.85);
  setJoint(pose, 'chest', 0.08, -side * 0.25);
  setJoint(pose, 'head', 0.06, side * 0.2);
}

/** The X: arms and legs flung wide like a starfish, chest out. */
function starfish(pose: Pose): void {
  for (const [side, s] of [['L', -1], ['R', 1]] as const) {
    setJoint(pose, `upperArm${side}`, 0.15, 0, s * 2.2);
    setJoint(pose, `foreArm${side}`, 0.1, 0, s * 0.08);
    setJoint(pose, `thigh${side}`, 0.1, 0, s * 0.65);
    setJoint(pose, `foot${side}`, -0.3);
  }
  setJoint(pose, 'spine', 0.12);
  setJoint(pose, 'chest', 0.14);
  setJoint(pose, 'head', 0.1);
}

/**
 * Shapes the pose and `spin` for a dodge pose id, and says what the cape does; undefined for any
 * other pose, with `spin` left upright.
 */
export function dodgePose(pose: Pose, spin: Quaternion, snap: MotorSnapshot): CapeMoment | undefined {
  spin.identity();
  if (!snap.pose.startsWith(DODGE)) return undefined;
  clearPose(pose); // nothing of the movement pose underneath
  const p = snap.stateProgress;
  const turn = 2 * Math.PI * p * p * (3 - 2 * p);
  const way = snap.pose.slice(DODGE.length + 1);
  if (way === 'slipLeft' || way === 'slipRight') {
    const side = way === 'slipRight' ? 1 : -1;
    slip(pose, side);
    // Into the dodge and upright again by the end.
    spin.setFromAxisAngle(BACK, -side * SLIP_LEAN * Math.sin(Math.PI * p) ** 0.6);
    return null;
  }
  if (way === 'brake') {
    starfish(pose);
    return 'flare';
  }
  if (way === 'forward') {
    tuck(pose);
    spin.setFromAxisAngle(RIGHT, -turn);
  } else if (way === 'back') {
    tuck(pose);
    spin.setFromAxisAngle(RIGHT, turn);
  } else {
    barrel(pose);
    spin.setFromAxisAngle(BACK, way === 'right' ? -turn : turn);
  }
  return 'wrap';
}
