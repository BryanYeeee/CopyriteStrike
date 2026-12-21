// The specials' looks (docs/characters/m-man.md §10, §11). Flips and the screwdriver turn the
// whole figure through `spin`, so nothing unwinds backwards afterwards. Presentation only.
import { MathUtils, Quaternion, Vector3 } from 'three';
import type { MotorSnapshot } from '../../movement/types';
import { clearPose, setJoint, type Pose } from '../../presentation/pose';
import type { CapeMoment } from './cape';
import { METEOR } from './meteor/MeteorState';
import { SKY_BREAKER } from './skyBreaker/SkyBreakerState';

const X = new Vector3(1, 0, 0);
const Y = new Vector3(0, 1, 0);
const _turn = new Quaternion();

function both(pose: Pose, joint: 'upperArm' | 'foreArm' | 'thigh' | 'shin' | 'foot', x: number, spread = 0): void {
  setJoint(pose, `${joint}L`, x, 0, -spread);
  setJoint(pose, `${joint}R`, x, 0, spread);
}

/** Head over heels, fists together at the floor, legs straight up. */
function dive(pose: Pose): void {
  both(pose, 'upperArm', 3.05, -0.1);
  both(pose, 'foot', -0.9);
  setJoint(pose, 'head', 0.5);
}

/** One knee down, one fist on the floor, head up. */
function kneel(pose: Pose): void {
  setJoint(pose, 'thighL', 1.55);
  setJoint(pose, 'shinL', -1.6);
  setJoint(pose, 'thighR', -0.15, 0, 0.15);
  setJoint(pose, 'shinR', -1.7);
  setJoint(pose, 'spine', -0.45);
  setJoint(pose, 'chest', -0.2);
  setJoint(pose, 'upperArmR', 0.75, 0, -0.1);
  setJoint(pose, 'upperArmL', -0.5, 0, -0.6);
  setJoint(pose, 'foreArmL', 0.9);
  setJoint(pose, 'head', 0.75);
  pose.drop = 0.45;
}

/** Arms thrown up, back arched; `deep` bends him far back under someone's weight. */
function raise(pose: Pose, p: number, deep: number): void {
  const up = MathUtils.smoothstep(p, 0, 0.2);
  both(pose, 'upperArm', 3.0 * up, 0.25);
  both(pose, 'foreArm', 0.25);
  setJoint(pose, 'spine', 0.3 * up * deep);
  setJoint(pose, 'chest', 0.35 * up * deep);
  setJoint(pose, 'head', 0.25 * up);
  both(pose, 'thigh', -0.25 * up * deep, 0.03);
  both(pose, 'shin', -0.5 * up * (deep - 1));
  both(pose, 'foot', -0.7);
}

/** The double-fist hammer: down through them, legs kicked straight up in a V. */
function hammer(pose: Pose, p: number): void {
  const down = MathUtils.smoothstep(p, 0, 0.15);
  both(pose, 'upperArm', MathUtils.lerp(3.0, 0.7, down), -0.15);
  setJoint(pose, 'spine', MathUtils.lerp(0.5, -0.5, down));
  setJoint(pose, 'chest', MathUtils.lerp(0.4, -0.3, down));
  both(pose, 'thigh', 1.75 * down, 0.45);
  both(pose, 'foot', -0.8);
  setJoint(pose, 'head', 0.4 * down);
}

/** The special's pose, or undefined when none is running. */
export function specialPose(pose: Pose, spin: Quaternion, snap: MotorSnapshot): CapeMoment | undefined {
  const p = snap.stateProgress;
  if (snap.pose.startsWith(METEOR)) {
    clearPose(pose);
    if (snap.pose === `${METEOR}.kneel`) {
      kneel(pose);
      return null;
    }
    if (snap.pose === `${METEOR}.hop`) {
      raise(pose, 1, 0.5);
      return null;
    }
    dive(pose);
    const flip = snap.pose === METEOR ? 1 : MathUtils.smoothstep(p, 0, 1);
    const screw = snap.pose === METEOR ? p * Math.PI * 2 : 0;
    spin.setFromAxisAngle(Y, screw).multiply(_turn.setFromAxisAngle(X, -Math.PI * flip));
    return 'flat';
  }
  if (!snap.pose.startsWith(SKY_BREAKER)) return undefined;
  clearPose(pose);
  if (snap.pose === `${SKY_BREAKER}.windup`) raise(pose, p, 1);
  else if (snap.pose === `${SKY_BREAKER}.raise`) raise(pose, p, 2);
  else if (snap.pose === `${SKY_BREAKER}.spike`) hammer(pose, p);
  else {
    // A big front flip: tucked through the middle, opening out at the end.
    const tuck = Math.sin(Math.PI * p);
    both(pose, 'upperArm', MathUtils.lerp(2.4, 0.9, tuck), 0.6 * (1 - tuck));
    both(pose, 'foreArm', 1.6 * tuck);
    both(pose, 'thigh', 1.9 * tuck, 0.08);
    both(pose, 'shin', -2.2 * tuck);
    spin.setFromAxisAngle(X, -Math.PI * 2 * MathUtils.smoothstep(p, 0, 1));
    return 'flare';
  }
  return null;
}
