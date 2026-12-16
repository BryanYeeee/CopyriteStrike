// The dinosaur's body (docs/characters/george-pig.md §11, §14): the same joints as every rig,
// laid out as a stout biped with a heavy head and a tail from the hips (the scarf chain).
// Original shapes in the toy dino green, orange plates and cream belly.
import type { JointName } from '../../../presentation/pose';
import type { RigPart, SkeletonOverride } from '../../../presentation/ProceduralRig';

export const DINO_COLORS = {
  green: 0x4cc46a,
  greenDark: 0x2f9a4c,
  belly: 0xc8ecb0,
  plate: 0xff6a3d,
  white: 0xffffff,
  black: 0x1b1b1f,
} as const;

/** Parents and rest offsets that differ from the standard figure. */
export const DINO_SKELETON: SkeletonOverride = {
  hips: [null, 0, 0.74, 0],
  spine: ['hips', 0, 0.12, -0.04],
  chest: ['spine', 0, 0.2, -0.04],
  neck: ['chest', 0, 0.25, -0.06],
  head: ['neck', 0, 0.06, -0.04],
  upperArmL: ['chest', -0.24, 0.1, -0.16],
  foreArmL: ['upperArmL', 0, -0.17, 0],
  handL: ['foreArmL', 0, -0.15, 0],
  upperArmR: ['chest', 0.24, 0.1, -0.16],
  foreArmR: ['upperArmR', 0, -0.17, 0],
  handR: ['foreArmR', 0, -0.15, 0],
  thighL: ['hips', -0.2, -0.03, 0],
  shinL: ['thighL', 0, -0.32, 0],
  footL: ['shinL', 0, -0.3, 0],
  thighR: ['hips', 0.2, -0.03, 0],
  shinR: ['thighR', 0, -0.32, 0],
  footR: ['shinR', 0, -0.3, 0],
  scarf1: ['hips', 0, 0.02, 0.18],
  scarf2: ['scarf1', 0, 0, 0.42],
  scarf3: ['scarf2', 0, 0, 0.4],
};

const { green, greenDark, belly, plate, white, black } = DINO_COLORS;
const part = (
  joint: JointName, size: RigPart['size'], at: RigPart['at'], color: number,
): RigPart => ({ joint, size, at, color });

export function dinoParts(): RigPart[] {
  const parts: RigPart[] = [
    part('hips', [0.52, 0.42, 0.58], [0, 0.02, 0.05], green),
    part('spine', [0.46, 0.36, 0.52], [0, 0.1, 0], green),
    part('chest', [0.5, 0.42, 0.5], [0, 0.14, -0.02], green),
    part('chest', [0.38, 0.5, 0.1], [0, 0.0, -0.29], belly),
    part('neck', [0.24, 0.28, 0.26], [0, 0.1, -0.06], green),
    part('head', [0.46, 0.36, 0.5], [0, 0.14, -0.1], green),
    part('head', [0.34, 0.2, 0.32], [0, 0.06, -0.46], green),
    part('head', [0.32, 0.05, 0.3], [0, -0.04, -0.46], white),
    part('head', [0.07, 0.08, 0.04], [-0.17, 0.22, -0.3], white),
    part('head', [0.07, 0.08, 0.04], [0.17, 0.22, -0.3], white),
    part('head', [0.035, 0.05, 0.02], [-0.17, 0.22, -0.33], black),
    part('head', [0.035, 0.05, 0.02], [0.17, 0.22, -0.33], black),
    // Plates down the back and tail.
    part('spine', [0.1, 0.14, 0.2], [0, 0.24, 0.04], plate),
    part('chest', [0.1, 0.16, 0.2], [0, 0.28, 0.04], plate),
    part('hips', [0.1, 0.14, 0.22], [0, 0.26, 0.06], plate),
    part('scarf1', [0.09, 0.12, 0.2], [0, 0.2, 0.2], plate),
    part('scarf2', [0.08, 0.1, 0.18], [0, 0.15, 0.2], plate),
    // The tail.
    part('scarf1', [0.36, 0.32, 0.46], [0, 0, 0.2], green),
    part('scarf2', [0.26, 0.22, 0.42], [0, 0, 0.2], greenDark),
    part('scarf3', [0.14, 0.14, 0.42], [0, 0, 0.2], green),
  ];
  for (const side of ['L', 'R'] as const) {
    parts.push(
      part(`thigh${side}`, [0.3, 0.38, 0.32], [0, -0.14, 0], greenDark),
      part(`shin${side}`, [0.22, 0.34, 0.22], [0, -0.15, 0], green),
      part(`foot${side}`, [0.26, 0.1, 0.4], [0, -0.01, -0.1], greenDark),
      part(`upperArm${side}`, [0.1, 0.2, 0.1], [0, -0.08, 0], green),
      part(`foreArm${side}`, [0.08, 0.16, 0.08], [0, -0.07, 0], green),
      part(`hand${side}`, [0.1, 0.07, 0.12], [0, -0.03, -0.02], white),
    );
  }
  return parts;
}
