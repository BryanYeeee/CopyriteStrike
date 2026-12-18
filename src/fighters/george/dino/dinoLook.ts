// The dinosaur's body (docs/characters/george-pig.md §11, §14): the same joints as every rig,
// laid out as a stout biped with a heavy head and a tail from the hips (the scarf chain).
// The upper jaw moves with the head. The lower jaw stays on the neck during a bite.
import type { JointName } from '../../../presentation/pose';
import type { RigPart, SkeletonOverride } from '../../../presentation/ProceduralRig';

export const DINO_COLORS = {
  green: 0x49ba89,
  greenDark: 0x18845f,
  belly: 0x55c393,
  plate: 0x90dbca,
  mouth: 0x155c4b,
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

const { green, greenDark, belly, plate, mouth, white, black } = DINO_COLORS;
const part = (
  joint: JointName, size: RigPart['size'], at: RigPart['at'], color: number, rotate?: RigPart['rotate'],
): RigPart => ({ joint, size, at, color, rotate });

/** Set the diagonal of each square into the surface, leaving a pointed half above it. */
function spike(joint: JointName, y: number, z: number, size: number): RigPart {
  return part(joint, [0.08, size, size], [0, y, z], plate, [Math.PI / 4, 0, 0]);
}

function jaws(): RigPart[] {
  const parts = [
    part('head', [0.36, 0.14, 0.32], [0, 0.105, -0.46], green),
    part('head', [0.35, 0.02, 0.28], [0, 0.034, -0.475], mouth),
    // Fill the hinge behind the last tooth when the head tips up.
    part('neck', [0.305, 0.18, 0.16], [0, 0.061, -0.275], green),
    part('neck', [0.34, 0.085, 0.38], [0, -0.05, -0.465], green, [-0.13, 0, 0]),
    part('neck', [0.33, 0.02, 0.32], [0, -0.007, -0.49], mouth, [-0.13, 0, 0]),
  ];

  // Offset the two rows of teeth so their points interlock when the jaw closes.
  for (let i = 0; i < 4; i++) {
    const z = -0.374 - i * 0.065;
    for (const s of [-1, 1]) {
      parts.push(
        part('head', [0.035, 0.052, 0.052], [s * 0.155, 0.025, z], white, [Math.PI / 4, 0, 0]),
        part('neck', [0.035, 0.052, 0.052], [s * 0.145, 0.006 - i * 0.0085, z - 0.058], white, [Math.PI / 4, 0, 0]),
      );
    }
    parts.push(part('head', [0.055, 0.055, 0.035], [(i - 1.5) * 0.083, 0.024, -0.598],
      white, [0, 0, Math.PI / 4]));
  }
  for (const i of [-1, 0, 1]) {
    parts.push(part('neck', [0.055, 0.055, 0.035], [i * 0.083, -0.019, -0.629],
      white, [0, 0, Math.PI / 4]));
  }
  return parts;
}

export function dinoParts(): RigPart[] {
  const parts: RigPart[] = [
    part('hips', [0.52, 0.42, 0.58], [0, 0.02, 0.05], green),
    part('spine', [0.46, 0.36, 0.52], [0, 0.1, 0], green),
    part('chest', [0.5, 0.42, 0.5], [0, 0.14, -0.02], green),
    part('chest', [0.38, 0.5, 0.1], [0, 0.0, -0.29], belly),
    part('neck', [0.24, 0.28, 0.26], [0, 0.1, -0.06], green),
    part('head', [0.46, 0.36, 0.5], [0, 0.14, -0.1], green),
    ...jaws(),

    part('scarf1', [0.36, 0.32, 0.46], [0, 0, 0.2], green),
    part('scarf2', [0.26, 0.22, 0.42], [0, 0, 0.2], green),
    part('scarf3', [0.14, 0.14, 0.42], [0, 0, 0.2], green),

    // Each plate belongs to the block below it, including all three moving tail segments.
    spike('head', 0.246, 0.147, 0.133),
    spike('head', 0.062, 0.147, 0.123),
    spike('chest', 0.29, 0.228, 0.14),
    spike('chest', 0.095, 0.228, 0.135),
    spike('spine', 0.14, 0.258, 0.145),
    spike('scarf1', 0.16, 0.23, 0.155),
    spike('scarf2', 0.11, 0.085, 0.14),
    spike('scarf2', 0.11, 0.30, 0.125),
    spike('scarf3', 0.07, 0.095, 0.11),
    spike('scarf3', 0.07, 0.28, 0.095),
  ];
  for (const [side, s] of [['L', -1], ['R', 1]] as const) {
    // Angle each eye around the corner so its pupil also reads in profile.
    const turn: RigPart['rotate'] = [0, -s * 0.59, 0];
    parts.push(
      part('head', [0.15, 0.15, 0.084], [s * 0.142, 0.241, -0.345], greenDark, turn),
      part('head', [0.119, 0.119, 0.018], [s * 0.17, 0.241, -0.386], white, turn),
      part('head', [0.059, 0.061, 0.014], [s * 0.172, 0.24, -0.401], black, turn),
      part(`thigh${side}`, [0.3, 0.38, 0.32], [0, -0.14, 0], green),
      part(`shin${side}`, [0.22, 0.34, 0.22], [0, -0.15, 0], greenDark),
      part(`foot${side}`, [0.26, 0.1, 0.4], [0, -0.01, -0.1], greenDark),
      part(`upperArm${side}`, [0.1, 0.2, 0.1], [0, -0.08, 0], greenDark),
      part(`foreArm${side}`, [0.08, 0.16, 0.08], [0, -0.07, 0], greenDark),
      part(`hand${side}`, [0.1, 0.07, 0.12], [0, -0.03, -0.02], greenDark),
    );
    for (const finger of [-1, 0, 1]) {
      parts.push(part(`hand${side}`, [0.032, 0.082, 0.035], [finger * 0.044, -0.091, -0.045],
        greenDark, [0.22, 0, finger * 0.4]));
    }
  }
  return parts;
}
