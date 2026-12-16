// George's pig look (docs/characters/george-pig.md §14): a round pink toddler with a big head and
// snout, a toy-blue tee, red sneakers and a curly tail. Original design; first pass.
import { bodyParts, type RigPart } from '../../presentation/ProceduralRig';
import type { JointName } from '../../presentation/pose';

export const GEORGE_COLORS = {
  skin: 0xf4a6b8,
  skinDark: 0xe58aa0,
  nostril: 0x6b2f45,
  cheek: 0xff8aa0,
  eye: 0x241a22,
  tee: 0x4a8fd6,
  teeDark: 0x2f6fb8,
  white: 0xffffff,
  stripe: 0xffd23f,
  sneaker: 0x1b1b1f,
  sole: 0xf4f0e8,
  yellow: 0xffd23f,
} as const;

const C = GEORGE_COLORS;

export function georgeParts(): RigPart[] {
  const solid = (
    joint: JointName, color: number, size: RigPart['size'], at: RigPart['at'],
    rotate?: RigPart['rotate'],
  ): RigPart => ({ joint, color, size, at, rotate });

  const parts: RigPart[] = [
    ...bodyParts(C.skin).filter((p) => ['neck'].includes(p.joint)),
    // A big round belly in a blue tee, with a darker hem.
    solid('hips', C.teeDark, [0.6, 0.12, 0.52], [0, -0.06, 0]),
    solid('hips', C.tee, [0.64, 0.26, 0.56], [0, 0.06, 0]),
    solid('spine', C.tee, [0.74, 0.32, 0.62], [0, 0.1, 0]),
    solid('spine', C.tee, [0.58, 0.28, 0.12], [0, 0.04, -0.34]),
    solid('chest', C.tee, [0.7, 0.28, 0.44], [0, 0.1, 0]),
    // A big head: a long snout tipped up, nostrils, wide eyes, a big round cheek, small ears.
    // The head is three overlapping boxes, so its corners are cut instead of square.
    solid('head', C.skin, [0.68, 0.36, 0.44], [0, 0.11, 0]),
    solid('head', C.skin, [0.56, 0.5, 0.44], [0, 0.11, 0]),
    solid('head', C.skin, [0.56, 0.36, 0.54], [0, 0.11, 0]),
    solid('head', C.skin, [0.3, 0.2, 0.2], [0, 0.08, -0.33]),
    solid('head', C.skinDark, [0.3, 0.2, 0.03], [0, 0.08, -0.44]),
    solid('head', C.nostril, [0.05, 0.06, 0.02], [-0.07, 0.08, -0.46]),
    solid('head', C.nostril, [0.05, 0.06, 0.02], [0.07, 0.08, -0.46]),
    solid('head', C.white, [0.1, 0.13, 0.02], [-0.14, 0.20, -0.255]),
    solid('head', C.white, [0.1, 0.13, 0.02], [0.14, 0.20, -0.255]),
    solid('head', C.eye, [0.05, 0.07, 0.025], [-0.14, 0.19, -0.265]),
    solid('head', C.eye, [0.05, 0.07, 0.025], [0.14, 0.19, -0.265]),
    solid('head', C.cheek, [0.17, 0.17, 0.02], [-0.2, 0.02, -0.255]),
    solid('head', C.cheek, [0.17, 0.17, 0.02], [0.2, 0.02, -0.255]),
    solid('head', C.skinDark, [0.2, 0.04, 0.02], [0, -0.02, -0.255]),
    solid('head', C.skin, [0.14, 0.18, 0.06], [-0.26, 0.38, 0.0], [0, 0, 0.5]),
    solid('head', C.skin, [0.14, 0.18, 0.06], [0.26, 0.38, 0.0], [0, 0, -0.5]),
    // A curly tail: three small boxes on the hips.
    solid('hips', C.skinDark, [0.06, 0.06, 0.06], [0, 0.0, 0.3]),
    solid('hips', C.skinDark, [0.06, 0.06, 0.06], [0.06, 0.07, 0.34]),
    solid('hips', C.skinDark, [0.06, 0.06, 0.06], [0.01, 0.13, 0.32]),
  ];

  for (const side of ['L', 'R'] as const) {
    parts.push(
      // Thin limbs, short black shoes.
      solid(`upperArm${side}`, C.tee, [0.16, 0.16, 0.16], [0, -0.02, 0]),
      solid(`upperArm${side}`, C.skin, [0.09, 0.3, 0.09], [0, -0.15, 0]),
      solid(`foreArm${side}`, C.skin, [0.08, 0.28, 0.08], [0, -0.14, 0]),
      solid(`hand${side}`, C.skin, [0.1, 0.1, 0.1], [0, -0.04, 0]),
      solid(`thigh${side}`, C.skin, [0.1, 0.42, 0.1], [0, -0.21, 0]),
      solid(`shin${side}`, C.skin, [0.09, 0.4, 0.09], [0, -0.2, 0]),
      solid(`foot${side}`, C.sneaker, [0.16, 0.09, 0.2], [0, -0.01, -0.04]),
    );
  }
  return parts;
}
