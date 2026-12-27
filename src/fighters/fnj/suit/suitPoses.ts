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

/** A haymaker. `q`: 0 start, 1 contact, 2 end; `s` 1 is the right hand. The arm itself is aimed later. */
export function haymaker(pose: Pose, q: number, s: number, standing: boolean): void {
  const cocked = MathUtils.smoothstep(q, 0, 0.4) * (1 - MathUtils.smoothstep(q, 0.5, 0.95));
  const out = MathUtils.smoothstep(q, 0.5, 1) * (1 - MathUtils.smoothstep(q, 1.45, 2));
  torso(pose, 0.12 * cocked - 0.3 * out, s * (1.05 * out - 0.95 * cocked), -0.1 * s * out);
  const [arm, other] = s > 0 ? ['R', 'L'] as const : ['L', 'R'] as const;
  setJoint(pose, `upperArm${arm}`, -0.7 * cocked, 0, s * (0.5 + 0.55 * cocked));
  setJoint(pose, `foreArm${arm}`, 2.1 * cocked + 0.3);
  setJoint(pose, `upperArm${other}`, 0.95 * cocked - 0.7 * out, 0, -s * (0.45 + 0.3 * out));
  setJoint(pose, `foreArm${other}`, 1.7);
  if (!standing) return;
  const front = 0.2 + 0.6 * out, back = 0.2 - 0.7 * out;
  const knee = -0.4 - 0.35 * out;
  if (s > 0) stance(pose, SUIT_LEGS, front, knee, back, -0.35, 0.22);
  else stance(pose, SUIT_LEGS, back, -0.35, front, knee, 0.22);
}

/** Arms thrown wide and shaking, then both palms together out in front. */
export function thunder(pose: Pose, q: number, tremble: number, standing: boolean): void {
  const wide = MathUtils.smoothstep(q, 0, 0.45) * (1 - MathUtils.smoothstep(q, 0.52, 0.98));
  const shut = MathUtils.smoothstep(q, 0.55, 1) * (1 - MathUtils.smoothstep(q, 1.6, 2));
  torso(pose, 0.38 * wide - 0.38 * shut + 0.02 * tremble, 0, 0.02 * tremble);
  for (const [side, s] of [['L', -1], ['R', 1]] as const) {
    setJoint(pose, `upperArm${side}`, 1.5 * shut - 0.25 * wide, s * 0.55 * shut, s * (1.5 * wide + 0.05 + 0.04 * tremble));
    setJoint(pose, `foreArm${side}`, 0.35 * wide + 0.25 * shut + 0.05 * tremble, 0, s * 0.35 * wide);
  }
  if (standing) stance(pose, SUIT_LEGS, 0.5 + 0.3 * shut, -0.75, 0.3 - 0.75 * shut, -0.6, 0.34);
}

/** The elbow drop, by the state's phase. */
export function elbow(pose: Pose, phase: string): void {
  if (phase === 'fnj.rise') {
    legs(pose, 1.5, -1.9, -0.1, -0.35, false, 0.1);
    torso(pose, 0.12, -0.25, 0);
    setJoint(pose, 'upperArmR', 2.9, 0, 0.12);
    setJoint(pose, 'foreArmR', 0.15);
    setJoint(pose, 'upperArmL', -0.5, 0, -0.5);
    setJoint(pose, 'foreArmL', 1.7);
  } else if (phase === 'fnj.hang') {
    doubleBiceps(pose, 1);
    legs(pose, 1.3, -1.8, 1.1, -1.8, false, 0.22);
    torso(pose, 0.35, 0.5, 0);
    handOnHip(pose);
  } else {
    // On his side: the lower knee tucked, the upper leg trailing. The arms are aimed later.
    const down = phase === 'fnj.landed';
    legs(pose, down ? 0.5 : -0.25, down ? -0.7 : -0.35, down ? 1.2 : 0.95, down ? -1.5 : -1.7, false, down ? 0.34 : 0.2);
    torso(pose, 0.1, 0.12, down ? -0.12 : 0.18);
    setJoint(pose, 'head', 0.1, -0.25, down ? 0.3 : 0.15);
    handOnHip(pose);
    if (down) pose.drop = 0.3;
  }
}

/** The arm that isn't doing the work: left fist on his waist, elbow out. */
function handOnHip(pose: Pose): void {
  setJoint(pose, 'upperArmL', -0.1, 0, -0.95);
  setJoint(pose, 'foreArmL', 0.25, 0, 1.95);
  setJoint(pose, 'handL', 0, 0, 0.35);
}

/** Diving onto a fist, and the kneel it lands in. `s` 1 is the right hand; that arm is aimed later. */
export function smash(pose: Pose, landed: boolean, s: number): void {
  const arm = s > 0 ? 'R' : 'L', other = s > 0 ? 'L' : 'R';
  if (landed) {
    // The other knee up, this one on the floor, the free arm flung up behind him.
    if (s > 0) legs(pose, 1.5, -1.55, -0.1, -1.45, false, 0.22);
    else legs(pose, -0.1, -1.45, 1.5, -1.55, false, 0.22);
    torso(pose, -0.85, s * 0.5, -s * 0.12);
    setJoint(pose, 'head', 0.75, -s * 0.2, 0);
    setJoint(pose, `upperArm${other}`, -1.5, 0, -s * 0.75);
    setJoint(pose, `foreArm${other}`, 0.25);
    pose.drop = 0.3;
  } else {
    if (s > 0) legs(pose, 1.35, -1.9, -0.35, -0.9, false, 0.12);
    else legs(pose, -0.35, -0.9, 1.35, -1.9, false, 0.12);
    torso(pose, -0.35, s * 0.7, 0);
    setJoint(pose, 'head', 0.3, -s * 0.3, 0);
    setJoint(pose, `upperArm${other}`, -0.9, 0, -s * 1.1);
    setJoint(pose, `foreArm${other}`, 1.2);
  }
  setJoint(pose, `upperArm${arm}`, 1.2, 0, s * 0.2);
}

/** A clap with nothing to brace against: his back leads, and hands and feet trail out in front. */
export function recoil(pose: Pose, q: number): void {
  const out = MathUtils.smoothstep(q, 0.9, 1.15) * (1 - MathUtils.smoothstep(q, 1.6, 2));
  torso(pose, -0.5 * out, 0, 0);
  setJoint(pose, 'head', 0.3 * out);
  legs(pose, 0.3 + 1.35 * out, -0.5 + 0.48 * out, 0.15 + 1.25 * out, -0.6 + 0.5 * out, false, 0.22);
}
