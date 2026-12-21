// The zoom's looks (docs/characters/m-man.md §8.1, §8.2): the cocked windup, two fists leading
// with the body along the way he flies, and the sideways fist-pump punch. Presentation only.
import { MathUtils, Quaternion, Vector3 } from 'three';
import type { MotorSnapshot } from '../../../movement/types';
import { clearPose, setJoint, type Pose } from '../../../presentation/pose';
import type { CapeMoment } from '../cape';
import { FLANK } from './FlankState';
import { RELEASE } from './Charged';
import { ZOOM } from './ZoomState';

/** How far a fly-by punch rolls him onto his side (rad). */
const BANK = MathUtils.degToRad(70);
const _long = new Vector3();

/** The running fly-by punch: its hand, and how far through it is (0..1). */
export interface FlyPunch { hand: 'L' | 'R'; progress: number }

function windup(pose: Pose): void {
  setJoint(pose, 'upperArmL', 1.55, 0, -0.1);
  setJoint(pose, 'upperArmR', 1.1, 0, 1.35);
  setJoint(pose, 'foreArmR', 2.4);
  setJoint(pose, 'spine', 0, -0.35);
  setJoint(pose, 'chest', 0, -0.55);
  setJoint(pose, 'head', 0, 0.8);
  setJoint(pose, 'thighL', 0.7);
  setJoint(pose, 'shinL', -1.2);
  setJoint(pose, 'thighR', -0.3);
  setJoint(pose, 'shinR', -0.5);
  setJoint(pose, 'footL', -0.6);
  setJoint(pose, 'footR', -0.8);
}

/** Both fists forward, legs together straight back, body along the velocity. */
function rocket(pose: Pose, snap: MotorSnapshot): void {
  const { x, y, z } = snap.velocity;
  const climb = Math.hypot(x, y, z) > 1 ? Math.atan2(y, Math.hypot(x, z)) : 0;
  pose.pitch = -(Math.PI / 2 - climb);
  for (const side of ['L', 'R'] as const) {
    setJoint(pose, `upperArm${side}`, 3.0, 0, side === 'L' ? -0.12 : 0.12);
    setJoint(pose, `thigh${side}`, 0, 0, side === 'L' ? 0.04 : -0.04);
    setJoint(pose, `shin${side}`, -0.05);
    setJoint(pose, `foot${side}`, -0.95);
  }
  setJoint(pose, 'neck', 0.45);
  setJoint(pose, 'head', 0.55);
}

/** One fist stays out front; the other comes back to the hip as its knee drives up. */
function pump(pose: Pose, punch: FlyPunch, weight: number): void {
  const back = punch.hand === 'L' ? 'R' : 'L';
  const s = back === 'R' ? 1 : -1;
  setJoint(pose, `upperArm${punch.hand}`, 3.05, 0, -s * 0.05);
  setJoint(pose, `upperArm${back}`, MathUtils.lerp(3.0, -0.2, weight), 0, s * (0.12 + 0.4 * weight));
  setJoint(pose, `foreArm${back}`, 2.1 * weight);
  setJoint(pose, `thigh${back}`, 1.5 * weight);
  setJoint(pose, `shin${back}`, -2.1 * weight);
  setJoint(pose, 'spine', 0, -s * 0.25 * weight);
  setJoint(pose, 'chest', 0, -s * 0.45 * weight);
}

/** The superhero carry: both arms wrapped round them, ahead of his chest. */
function cradle(pose: Pose): void {
  for (const side of ['L', 'R'] as const) {
    const s = side === 'L' ? -1 : 1;
    setJoint(pose, `upperArm${side}`, 2.6, 0, s * 0.45);
    setJoint(pose, `foreArm${side}`, 0.3, 0, -s * 0.9);
  }
}

/**
 * The pitcher's wind-up, standing straight up in mid-air: hands together as the front knee comes
 * high, the right arm drawn far back, then whipped over the top (from RELEASE) into a long stride.
 */
function pitch(pose: Pose, p: number): void {
  const { lerp, smoothstep } = MathUtils;
  const kick = smoothstep(p, 0, 0.32);
  const wind = smoothstep(p, 0.25, 0.62);
  const throwing = smoothstep(p, RELEASE - 0.04, RELEASE + 0.16);
  // Right arm: hands together at the chest, far back and out, then over the top and down across.
  setJoint(pose, 'upperArmR',
    lerp(lerp(1.0 * kick, -1.5, wind), 1.0, throwing) + 1.8 * Math.sin(Math.PI * throwing),
    0, lerp(lerp(-0.2 * kick, 1.3, wind), -0.3, throwing));
  setJoint(pose, 'foreArmR', lerp(lerp(1.9 * kick, 1.3, wind), 0.1, throwing));
  // The glove arm points where he is throwing, then tucks.
  setJoint(pose, 'upperArmL', lerp(lerp(1.0 * kick, 1.6, wind), -0.5, throwing), 0, 0.2 * kick - 0.5 * wind);
  setJoint(pose, 'foreArmL', lerp(lerp(1.9 * kick, 0.2, wind), 1.8, throwing));
  // Side-on as he loads, then the hips and shoulders tear through and he folds over the front leg.
  const twist = lerp(-1.15 * wind, 1.1, throwing);
  const lean = lerp(0.25 * wind, -0.55, throwing);
  setJoint(pose, 'hips', 0, twist * 0.4);
  setJoint(pose, 'spine', lean, twist * 0.4);
  setJoint(pose, 'chest', lean * 0.6, twist * 0.7);
  setJoint(pose, 'head', -lean * 0.8, -twist);
  // Front knee up high, then stepping down and forward.
  setJoint(pose, 'thighL', lerp(1.9 * kick, 0.9, throwing), 0, -0.05);
  setJoint(pose, 'shinL', lerp(-2.0 * kick, -0.5, throwing));
  setJoint(pose, 'footL', -0.5 * kick * (1 - throwing));
  setJoint(pose, 'thighR', lerp(-0.1 * wind, -0.8, throwing), 0, 0.08);
  setJoint(pose, 'shinR', lerp(-0.15 * wind, -1.3, throwing));
}

/** Held where the big throw ended: fist out, shoulders turned through, legs trailing. */
function followThrough(pose: Pose): void {
  pose.pitch = -0.15;
  setJoint(pose, 'upperArmR', 1.6, 0, -0.1);
  setJoint(pose, 'upperArmL', -0.9, 0, -0.5);
  setJoint(pose, 'foreArmL', 1.4);
  setJoint(pose, 'spine', -0.2, 0.5);
  setJoint(pose, 'chest', -0.15, 0.8);
  setJoint(pose, 'head', 0.3, -1.1);
  setJoint(pose, 'thighR', -0.2);
  setJoint(pose, 'shinR', -0.4);
  setJoint(pose, 'thighL', 0.8);
  setJoint(pose, 'shinL', -1.4);
}

/** A little jig in mid-air while he burns: swinging hips, one knee up and then the other kicked out. */
function dance(pose: Pose, p: number): void {
  const swing = Math.sin(p * Math.PI * 2);
  setJoint(pose, 'hips', 0, 0.14 * swing, 0.07 * swing);
  setJoint(pose, 'spine', 0, -0.09 * swing, -0.05 * swing);
  for (const side of ['L', 'R'] as const) {
    const s = side === 'L' ? -1 : 1;
    const up = Math.max(0, s * swing);
    const out = Math.max(0, -s * swing);
    setJoint(pose, `thigh${side}`, 0.4 * up - 0.06 * out, 0, s * (0.08 + 0.18 * out));
    setJoint(pose, `shin${side}`, -0.55 * up - 0.15);
    setJoint(pose, `foot${side}`, -0.6);
  }
  pose.drop = 0.02 * Math.abs(Math.sin(p * Math.PI * 4));
}

/** Two fingers to his right temple. */
function temple(pose: Pose): void {
  setJoint(pose, 'upperArmR', 1.35, 0, 0.75);
  setJoint(pose, 'foreArmR', 2.45, 0, -0.35);
  setJoint(pose, 'handR', 0.3);
}

/** Stretched along the arc on the way round; cocked and waiting once there. */
function flankPose(pose: Pose, snap: MotorSnapshot): CapeMoment {
  clearPose(pose);
  if (snap.pose === FLANK) {
    rocket(pose, snap);
    return 'flat';
  }
  // The smash itself is a punch action over this.
  windup(pose);
  return null;
}

/** Takes over the pose while he zooms or flanks; undefined when he isn't. */
export function zoomPose(
  pose: Pose, spin: Quaternion, snap: MotorSnapshot, punch: FlyPunch | null,
): CapeMoment | undefined {
  if (snap.pose.startsWith('mman.laser')) {
    clearPose(pose);
    temple(pose);
    setJoint(pose, 'upperArmL', -0.15, 0, -0.75);
    setJoint(pose, 'foreArmL', 0.5, 0, 1.5);
    if (snap.pose === 'mman.laser.air') dance(pose, snap.stateProgress);
    return null;
  }
  if (snap.pose.startsWith(FLANK)) return flankPose(pose, snap);
  if (!snap.pose.startsWith(ZOOM)) return undefined;
  clearPose(pose);
  if (snap.pose === `${ZOOM}.windup`) {
    windup(pose);
    return null;
  }
  if (snap.pose === `${ZOOM}.endlag`) {
    followThrough(pose);
    return null;
  }
  // The big wind-up is the one move that stands him up.
  if (snap.pose === `${ZOOM}.big`) {
    pitch(pose, snap.stateProgress);
    return null;
  }
  rocket(pose, snap);
  if (snap.pose === `${ZOOM}.grill`) {
    pose.pitch = 0;
    for (const side of ['L', 'R'] as const) {
      setJoint(pose, `upperArm${side}`, 1.35, 0, side === 'L' ? -0.2 : 0.2);
      setJoint(pose, `foreArm${side}`, 0.35);
    }
    setJoint(pose, 'head', -0.35);
    setJoint(pose, 'thighL', 0.15, 0, -0.08);
    setJoint(pose, 'shinL', -0.3);
    setJoint(pose, 'shinR', -0.15);
    return null;
  }
  if (snap.pose === `${ZOOM}.laser`) {
    temple(pose);
    return 'flat';
  }
  if (snap.pose === `${ZOOM}.carry`) {
    cradle(pose);
    return 'flat';
  }
  if (punch) {
    // Quick in, a beat held, then back level.
    const p = punch.progress;
    const weight = MathUtils.smoothstep(p, 0, 0.2) * (1 - MathUtils.smoothstep(p, 0.65, 1));
    pump(pose, punch, weight);
    _long.set(0, Math.cos(pose.pitch), Math.sin(pose.pitch));
    spin.setFromAxisAngle(_long, (punch.hand === 'L' ? -1 : 1) * BANK * weight);
  }
  return 'flat';
}
