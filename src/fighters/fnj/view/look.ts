import { bodyParts, MODEL_HEIGHT, ProceduralRig, type RigPart, type SkeletonOverride } from '../../../presentation/ProceduralRig';
import { F_HEIGHT, J_BODY } from '../duo/formation';

const INK = 0x221728, WHITE = 0xfffdf5, SKIN = 0xffc092;
const BLUE = 0x13bce9, NAVY = 0x1151b8, GREEN = 0x75c82c;
const GOLD = 0xffb413, HONEY = 0xffd035, AMBER = 0xd77909;
const SIDES = ['L', 'R'] as const;

function box(joint: RigPart['joint'], color: number, size: RigPart['size'], at: RigPart['at'],
  tilt = 0): RigPart {
  return { joint, color, size, at, rotate: [0, 0, tilt] };
}

export function makeF(): ProceduralRig {
  const parts = bodyParts(SKIN);
  for (const p of parts) {
    if (p.joint === 'spine' || p.joint === 'chest') p.color = BLUE;
    if (p.joint === 'hips') p.color = NAVY;
    if (p.joint === 'handR') {
      p.size = [0.096, 0.12, 0.102];
      p.at = [0, -0.06, 0];
    }
    if (p.joint.startsWith('foot')) p.color = INK;
  }
  parts.push(
    box('head', WHITE, [0.36, 0.33, 0.33], [0, 0.106, 0]),
    box('head', SKIN, [0.295, 0.21, 0.045], [0, 0.1, -0.161]),
    box('head', INK, [0.084, 0.014, 0.01], [0, 0.05, -0.186]),
    box('neck', WHITE, [0.31, 0.095, 0.285], [0, 0.005, 0]),
    box('spine', BLUE, [0.37, 0.27, 0.24], [0, 0.075, 0]),
    box('hips', NAVY, [0.38, 0.18, 0.25], [0, 0, 0]),
    // Two-tone pack with a raised flap and front straps.
    box('chest', GREEN, [0.47, 0.45, 0.25], [0, 0.04, 0.215]),
    box('chest', 0xb6fc69, [0.49, 0.24, 0.27], [0, 0.156, 0.218]),
    box('chest', 0x367530, [0.472, 0.022, 0.255], [0, 0.024, 0.218]),
    box('chest', 0x93e34a, [0.39, 0.025, 0.018], [0, 0.073, 0.354]),
    box('chest', 0x366721, [0.085, 0.075, 0.025], [0, 0.05, 0.355]),
    // A single slim grip and a small thumb folded over the hilt.
    box('handR', SKIN, [0.032, 0.069, 0.036], [-0.043, -0.084, -0.028], -0.34),
  );
  for (const side of SIDES) {
    const s = side === 'L' ? -1 : 1;
    parts.push(
      box('head', WHITE, [0.076, 0.128, 0.115], [s * 0.141, 0.303, 0.035], -s * 0.06),
      box('head', INK, [0.024, 0.034, 0.012], [s * 0.094, 0.126, -0.186]),
      box('head', INK, [0.026, 0.014, 0.01], [s * 0.05, 0.059, -0.186], s * 0.7),
      box('chest', GREEN, [0.058, 0.325, 0.305], [s * 0.168, 0.14, 0], s * 0.08),
      box(`upperArm${side}`, BLUE, [0.147, 0.2, 0.157], [0, -0.06, 0]),
      box(`thigh${side}`, NAVY, [0.18, 0.275, 0.194], [0, -0.13, 0]),
      box(`shin${side}`, WHITE, [0.146, 0.12, 0.16], [0, -0.35, 0]),
      box(`foot${side}`, INK, [0.155, 0.112, 0.29], [0, 0.012, -0.06]),
    );
  }
  const rig = new ProceduralRig(parts, GOLD);
  // Hood tips reach the same height as the hair on J Christ's rig.
  rig.root.scale.setScalar(F_HEIGHT / 1.86);
  return rig;
}

/** `thin`: half his arm's width; `wrist`: half his resting hand's; `shin`, `foot`: the same for a leg. */
export const GOLD_ARM = { upper: 0.32, fore: 0.3, fist: 1, punch: 7.3, thin: 0.068, wrist: 0.116 };
export const GOLD_LEG = { shin: 0.25, thin: 0.066, ankle: 0.07 };
export const RUBBER = GOLD;

export function fist(side: typeof SIDES[number]): RigPart[] {
  const hand = `hand${side}` as const;
  const s = side === 'L' ? -1 : 1;
  const parts = [
    box(hand, GOLD, [0.232, 0.19, 0.205], [0, -0.09, 0]),
    box(hand, HONEY, [0.091, 0.136, 0.1], [-s * 0.108, -0.084, -0.052]),
  ];
  for (let i = 0; i < 4; i++) {
    parts.push(box(hand, HONEY, [0.051, 0.11, 0.15], [(i - 1.5) * 0.058, -0.159, 0.02]));
  }
  return parts;
}

/** `faceOnly`: his eyes, muzzle and nose, to wear on something else. */
function buildJ(faceOnly: boolean): ProceduralRig {
  const layout: SkeletonOverride = {
    hips: [null, 0, 0.61, 0], chest: ['spine', 0, 0.18, 0],
    head: ['neck', 0, 0.02, 0],
  };
  const parts = [
    box('hips', GOLD, [0.686, 0.52, 0.556], [0, 0.14, 0]),
    box('chest', GOLD, [0.756, 0.74, 0.627], [0, 0.09, 0]),
    box('head', GOLD, [0.79, 0.63, 0.663], [0, 0.204, 0]),
    // A big open grin, its corners up in his cheeks, under a muzzle that lifts with it.
    box('head', INK, [0.4, 0.085, 0.06], [0, 0.028, -0.342]),
    box('head', INK, [0.31, 0.075, 0.06], [0, -0.04, -0.342]),
    box('head', INK, [0.19, 0.05, 0.06], [0, -0.092, -0.342]),
    box('head', WHITE, [0.25, 0.036, 0.03], [0, 0.034, -0.368]),
    box('head', 0xff7763, [0.17, 0.05, 0.03], [0, -0.072, -0.366]),
    box('head', HONEY, [0.33, 0.13, 0.14], [0, 0.128, -0.37]),
    box('head', INK, [0.166, 0.082, 0.069], [0, 0.161, -0.448]),
    box('hips', HONEY, [0.105, 0.225, 0.108], [0, 0.13, 0.315]),
  ];
  for (const side of SIDES) {
    const s = side === 'L' ? -1 : 1;
    layout[`thigh${side}`] = ['hips', s * 0.23, -0.01, 0];
    layout[`shin${side}`] = [`thigh${side}`, 0, -0.28, 0];
    layout[`foot${side}`] = [`shin${side}`, 0, -0.25, 0];
    layout[`upperArm${side}`] = ['chest', s * 0.404, 0.2, 0];
    parts.push(
      box('head', AMBER, [0.116, 0.32, 0.202], [s * 0.398, 0.075, 0.023], s * 0.09),
      box('head', INK, [0.239, 0.235, 0.08], [s * 0.211, 0.258, -0.32]),
      box('head', WHITE, [0.192, 0.187, 0.06], [s * 0.206, 0.266, -0.34]),
      box('head', INK, [0.066, 0.13, 0.06], [s * 0.216, 0.066, -0.342], -s * 0.42),
      box('head', HONEY, [0.19, 0.11, 0.123], [s * 0.15, 0.11, -0.382], s * 0.3),
      box('head', HONEY, [0.09, 0.1, 0.07], [s * 0.29, 0.1, -0.345], -s * 0.5),
      box(`thigh${side}`, GOLD, [0.139, 0.308, 0.145], [0, -0.14, 0]),
      box(`shin${side}`, GOLD, [0.123, 0.26, 0.13], [0, -0.125, 0]),
      box(`foot${side}`, HONEY, [0.189, 0.14, 0.31], [0, 0, -0.078]),
      box(`upperArm${side}`, GOLD, [0.139, 0.345, 0.145], [0, -0.155, 0]),
      box(`foreArm${side}`, GOLD, [0.114, 0.31, 0.12], [0, -0.147, 0]),
      ...fist(side),
    );
  }
  const shown = faceOnly ? parts.filter((p) => p.joint === 'head' && p.at[2] < -0.1) : parts;
  const rig = new ProceduralRig(shown, GOLD, layout);
  rig.root.scale.setScalar(J_BODY.standingHeight / MODEL_HEIGHT);
  return rig;
}

export const makeJ = (): ProceduralRig => buildJ(false);
export const makeJFace = (): ProceduralRig => buildJ(true);

export function scaleParts(parts: RigPart[], factor: number): RigPart[] {
  for (const part of parts) {
    for (const axis of [0, 1, 2] as const) {
      part.at[axis] *= factor;
      part.size[axis] *= factor;
    }
    if (part.bevel) part.bevel *= factor;
  }
  return parts;
}
