// George's pig form uses the same solid blocks and flat colour accents as the other fighters.
import {
  MODEL_HEIGHT, ProceduralRig, type FloorContact, type RigPart, type SkeletonOverride,
} from '../../presentation/ProceduralRig';
import { createPose, type JointName } from '../../presentation/pose';
import { GEORGE_POSES } from './poses';

export const GEORGE_COLORS = {
  skin: 0xffabd5,
  skinDark: 0xe880ad,
  nostril: 0x9b456b,
  cheek: 0xff79b5,
  smile: 0xbf3874,
  black: 0x18151d,
  tee: 0x428fd1,
  teeDark: 0x306fb4,
  white: 0xffffff,
  yellow: 0xffd23f,
} as const;

const C = GEORGE_COLORS;

// Keep the standard hips, legs and stride. Set the shoulders out to clear the blue shirt.
const PIG_SKELETON: SkeletonOverride = {
  neck: ['chest', 0, 0.11, 0],
  head: ['neck', 0, 0.06, -0.04],
  upperArmL: ['chest', -0.33, 0.045, 0],
  upperArmR: ['chest', 0.33, 0.045, 0],
};

// The snout, ears, shirt corners and tail extend past the standard roll contacts.
export const PIG_CONTACTS: FloorContact[] = [
  ['head', 0.18, 0.31], ['head', 0.43, 0.01, 0.3], ['head', 0.43, 0.01, -0.3],
  ['head', -0.07, 0.01, 0.3], ['head', -0.07, 0.01, -0.3],
  ['head', 0.1, 0.015, -0.55], ['head', 0.27, 0.015, -0.53], ['head', 0.59, 0.04, 0.09],
  ['spine', 0.3, 0.02, 0.26], ['spine', 0.3, 0.02, -0.26],
  ['spine', -0.18, 0.05, 0.24], ['spine', -0.18, 0.05, -0.24],
  ['hips', 0, 0.06, 0.39], ['hips', 0.13, 0.03, 0.42],
  ['shinL', 0, 0.06], ['shinR', 0, 0.06],
  ['footL', 0, 0.06], ['footR', 0, 0.06],
  ['footL', 0, 0.05, -0.13], ['footR', 0, 0.05, -0.13],
  ['handL', -0.06, 0.06], ['handR', -0.06, 0.06],
];

export function georgeParts(): RigPart[] {
  const parts: RigPart[] = [];
  function box(
    joint: JointName, color: number, size: RigPart['size'], at: RigPart['at'],
    rotate?: RigPart['rotate'],
  ): void {
    parts.push({ joint, color, size, at, rotate });
  }

  box('spine', C.tee, [0.68, 0.49, 0.56], [0, 0.065, 0]);
  box('spine', C.teeDark, [0.69, 0.06, 0.57], [0, -0.2, 0]);
  box('neck', C.skin, [0.24, 0.18, 0.22], [0, 0.04, 0]);
  box('head', C.skin, [0.71, 0.52, 0.62], [0, 0.18, 0]);

  // One upturned muzzle with a deeper pink nose plate and two nostrils.
  box('head', C.skin, [0.29, 0.18, 0.245], [0, 0.162, -0.396], [0.14, 0, 0]);
  box('head', C.skinDark, [0.308, 0.198, 0.036], [0, 0.18, -0.532], [0.14, 0, 0]);
  box('head', C.smile, [0.16, 0.024, 0.014], [0, 0.002, -0.314]);

  // A single square curl, visible from behind.
  box('hips', C.skin, [0.05, 0.05, 0.14], [0, 0, 0.34]);
  box('hips', C.skin, [0.16, 0.05, 0.05], [0.055, 0, 0.42]);
  box('hips', C.skin, [0.05, 0.14, 0.05], [0.11, 0.09, 0.42]);
  box('hips', C.skin, [0.11, 0.05, 0.05], [0.03, 0.135, 0.42]);

  for (const [side, s] of [['L', -1], ['R', 1]] as const) {
    box('head', C.skin, [0.125, 0.23, 0.095], [s * 0.2, 0.51, 0.08], [0, 0, -s * 0.32]);
    box('head', C.skinDark, [0.068, 0.135, 0.012], [s * 0.21, 0.532, 0.03], [0, 0, -s * 0.32]);
    box('head', C.white, [0.12, 0.12, 0.015], [s * 0.192, 0.347, -0.315]);
    box('head', C.black, [0.061, 0.074, 0.012], [s * 0.181, 0.343, -0.327]);
    box('head', C.nostril, [0.05, 0.066, 0.016], [s * 0.072, 0.18, -0.553], [0.14, 0, 0]);
    box('head', C.cheek, [0.13, 0.12, 0.012], [s * 0.252, 0.12, -0.314]);
    box('head', C.smile, [0.065, 0.024, 0.014], [s * 0.101, 0.02, -0.314], [0, 0, s * 0.62]);

    box(`upperArm${side}`, C.skin, [0.09, 0.34, 0.09], [0, -0.15, 0]);
    box(`foreArm${side}`, C.skin, [0.08, 0.31, 0.08], [0, -0.15, 0]);
    box(`hand${side}`, C.skin, [0.106, 0.115, 0.105], [0, -0.05, 0]);
    box(`thigh${side}`, C.skin, [0.1, 0.46, 0.1], [0, -0.225, 0]);
    box(`shin${side}`, C.skin, [0.09, 0.44, 0.09], [0, -0.215, 0]);
    box(`foot${side}`, C.black, [0.16, 0.09, 0.235], [0, 0.005, -0.05]);
  }
  return parts;
}

export function createGeorgeRig(): ProceduralRig {
  return new ProceduralRig(georgeParts(), C.yellow, PIG_SKELETON);
}

export function createGeorgePortraitSubject(height: number): ProceduralRig {
  const rig = createGeorgeRig();
  const pose = createPose();
  GEORGE_POSES.idle!(pose, { phase: 0, speed: 0, time: 0 });
  rig.apply(pose, 1, 1);
  rig.root.scale.setScalar(height / MODEL_HEIGHT);
  return rig;
}
