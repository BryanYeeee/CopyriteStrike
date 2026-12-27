import { bodyParts, MODEL_HEIGHT, ProceduralRig, type RigPart, type SkeletonOverride } from '../../../presentation/ProceduralRig';
import { BLUE_J_BODY, F_HEIGHT, J_BODY } from '../duo/formation';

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

const COBALT = 0x114bc9, OCEAN = 0x082e91, AZURE = 0x2477f6, TEAL = 0x19dbd8;
const MIDNIGHT = 0x03112d;
export const GOLD_ARM = { upper: 0.32, fore: 0.3, fist: 1, punch: 7.3 };
export const BLUE_ARM = { upper: 0.42, fore: 0.36, fist: 0.43, punch: 4.38 };

export function fist(side: typeof SIDES[number], blue: boolean): RigPart[] {
  const hand = `hand${side}` as const;
  const s = side === 'L' ? -1 : 1;
  const fur = blue ? COBALT : GOLD;
  const trim = blue ? AZURE : HONEY;
  const shade = blue ? OCEAN : AMBER;
  const parts = [
    box(hand, INK, [0.183, 0.047, 0.18], [0, 0.034, 0]),
    box(hand, blue ? TEAL : 0xde2345, [0.19, 0.013, 0.19], [0, 0.027, 0]),
    box(hand, shade, [0.174, 0.07, 0.175], [0, 0.01, 0]),
    box(hand, fur, [0.232, 0.19, 0.205], [0, -0.09, 0]),
    box(hand, trim, [0.091, 0.136, 0.1], [-s * 0.108, -0.084, -0.052]),
  ];
  for (let i = 0; i < 4; i++) {
    parts.push(box(hand, trim, [0.051, 0.11, 0.15], [(i - 1.5) * 0.058, -0.159, 0.02]));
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
    box('head', INK, [0.23, 0.18, 0.065], [0, 0.006, -0.35]),
    box('head', 0xff7763, [0.105, 0.068, 0.033], [0, -0.044, -0.384]),
    box('head', HONEY, [0.33, 0.154, 0.14], [0, 0.128, -0.37]),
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
      box('head', HONEY, [0.109, 0.23, 0.123], [s * 0.145, 0.021, -0.388], s * 0.34),
      box('head', WHITE, [0.048, 0.04, 0.03], [s * 0.036, 0.035, -0.388]),
      box(`thigh${side}`, GOLD, [0.139, 0.308, 0.145], [0, -0.14, 0]),
      box(`shin${side}`, GOLD, [0.123, 0.26, 0.13], [0, -0.125, 0]),
      box(`foot${side}`, HONEY, [0.189, 0.14, 0.31], [0, 0, -0.078]),
      box(`upperArm${side}`, GOLD, [0.139, 0.345, 0.145], [0, -0.155, 0]),
      box(`foreArm${side}`, GOLD, [0.114, 0.31, 0.12], [0, -0.147, 0]),
      ...fist(side, false),
    );
  }
  const shown = faceOnly ? parts.filter((p) => p.joint === 'head' && p.at[2] < -0.1) : parts;
  const rig = new ProceduralRig(shown, GOLD, layout);
  rig.root.scale.setScalar(J_BODY.standingHeight / MODEL_HEIGHT);
  return rig;
}

export const makeJ = (): ProceduralRig => buildJ(false);
export const makeJFace = (): ProceduralRig => buildJ(true);

function blueFace(): RigPart[] {
  const parts = [
    { ...box('head', COBALT, [0.82, 0.81, 0.86], [0, 0.257, 0.084]), bevel: 0.188 },
    { ...box('head', AZURE, [0.36, 0.029, 0.077], [0, 0.653, -0.144]), bevel: 0.014 },
    box('head', MIDNIGHT, [0.14, 0.064, 0.035], [0, 0.033, -0.354]),
    box('head', OCEAN, [0.216, 0.106, 0.103], [0, 0.148, -0.376]),
    box('head', MIDNIGHT, [0.114, 0.066, 0.045], [0, 0.144, -0.433]),
  ];
  // Five turquoise eyes radiate out from the muzzle in dark, offset sockets.
  for (let i = -2; i <= 2; i++) {
    const angle = i * 0.69;
    const dx = -Math.sin(angle), dy = Math.cos(angle);
    parts.push(
      { ...box('head', MIDNIGHT, [0.119, 0.247, 0.054], [dx * 0.262, 0.161 + dy * 0.296, -0.35], angle), bevel: 0.025 },
      { ...box('head', TEAL, [0.098, 0.198, 0.041], [dx * 0.246, 0.155 + dy * 0.278, -0.387], angle), bevel: 0.019 },
    );
  }
  for (const side of [-1, 1]) {
    parts.push(
      box('head', OCEAN, [0.078, 0.149, 0.096], [side * 0.103, 0.102, -0.378], side * 0.29),
      box('head', WHITE, [0.037, 0.027, 0.023], [side * 0.026, 0.038, -0.37]),
      { ...box('head', OCEAN, [0.034, 0.084, 0.049], [side * 0.407, 0.264, 0.045], side * 0.13), bevel: 0.016 },
      { ...box('head', AZURE, [0.035, 0.046, 0.173], [side * 0.38, 0.567, 0.112]), bevel: 0.016 },
    );
  }
  return parts;
}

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

export function makeBlueJ(): ProceduralRig {
  const layout: SkeletonOverride = {
    hips: [null, 0, 0.89, 0], chest: ['spine', 0, 0.21, 0],
    neck: ['chest', 0, 0.28, -0.13], head: ['neck', 0, 0.02, 0],
  };
  const parts: RigPart[] = [
    // Overlapping facets curve the back from the crown down to the tail.
    { ...box('hips', COBALT, [0.467, 0.568, 0.502], [0, 0.14, 0.052]), bevel: 0.137 },
    { ...box('chest', COBALT, [0.524, 0.864, 0.605], [0, 0.158, 0.033]), bevel: 0.171,
      rotate: [-0.18, 0, 0] },
    { ...box('hips', COBALT, [0.047, 0.052, 0.18], [0, -0.021, 0.334]), rotate: [-0.33, 0, 0] },
    { ...box('hips', COBALT, [0.028, 0.032, 0.089], [0, 0.03, 0.434]), rotate: [-0.78, 0, 0] },
    ...scaleParts(blueFace(), 0.79),
  ];
  for (const side of SIDES) {
    const s = side === 'L' ? -1 : 1;
    layout[`thigh${side}`] = ['hips', s * 0.158, -0.01, 0.045];
    layout[`shin${side}`] = [`thigh${side}`, 0, -0.44, 0];
    layout[`foot${side}`] = [`shin${side}`, 0, -0.4, 0];
    layout[`upperArm${side}`] = ['chest', s * 0.291, 0.23, -0.04];
    layout[`foreArm${side}`] = [`upperArm${side}`, 0, -BLUE_ARM.upper, 0];
    layout[`hand${side}`] = [`foreArm${side}`, 0, -BLUE_ARM.fore, 0];
    parts.push(
      { ...box(`thigh${side}`, COBALT, [0.084, 0.465, 0.09], [0, -0.22, 0]), bevel: 0.021 },
      { ...box(`shin${side}`, COBALT, [0.071, 0.427, 0.078], [0, -0.2, 0]), bevel: 0.019 },
      { ...box(`foot${side}`, COBALT, [0.097, 0.078, 0.176], [0, 0, -0.048]), bevel: 0.018 },
      { ...box(`upperArm${side}`, COBALT, [0.092, 0.453, 0.099], [0, -0.2, 0]), bevel: 0.024 },
      { ...box(`foreArm${side}`, COBALT, [0.076, 0.385, 0.08], [0, -0.18, 0]), bevel: 0.021 },
      ...scaleParts(fist(side, true), BLUE_ARM.fist),
    );
  }
  const rig = new ProceduralRig(parts, TEAL, layout);
  rig.root.scale.setScalar(BLUE_J_BODY.standingHeight / MODEL_HEIGHT);
  return rig;
}
