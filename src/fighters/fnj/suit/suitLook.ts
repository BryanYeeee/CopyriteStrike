// The Suit's body (§12): a towering golden bodybuilder with J's face for a hood and F's scowling out
// of its mouth. The three spare joints are the pecs and the belly, so they can bounce.
import { MODEL_HEIGHT, ProceduralRig, type RigPart, type SkeletonOverride } from '../../../presentation/ProceduralRig';
import { fist, scaleParts } from '../view/look';
import { SUIT_HEIGHT } from './tuning';

const INK = 0x221728, WHITE = 0xfffdf5, SKIN = 0xffd9bd;
const GOLD = 0xffb413, HONEY = 0xffc62a, AMBER = 0xd77909, LINE = 0x9c5406;
/** Thigh and shin (m, model size). */
export const SUIT_LEGS = [0.35, 0.3] as const;
/** How much bigger his fists are than J's. */
const FISTS = 1.55;
export const PEC_L = 'scarf1', PEC_R = 'scarf2', BELLY = 'scarf3';

function slab(joint: RigPart['joint'], color: number, size: RigPart['size'], at: RigPart['at'], bevel = 0, tilt = 0, pitch = 0): RigPart {
  return { joint, color, size, at, rotate: [pitch, 0, tilt], ...(bevel ? { bevel } : {}) };
}

function hood(): RigPart[] {
  const parts = [
    slab('head', GOLD, [0.62, 0.52, 0.54], [0, 0.17, 0.04], 0.12),
    // The mouth he looks out of, and his face in it.
    slab('head', INK, [0.42, 0.25, 0.08], [0, 0.04, -0.215]),
    slab('head', SKIN, [0.35, 0.21, 0.06], [0, 0.035, -0.24]),
    slab('head', INK, [0.13, 0.018, 0.02], [0, -0.035, -0.272]),
    // J's muzzle hangs over it like a visor.
    slab('head', HONEY, [0.34, 0.13, 0.2], [0, 0.2, -0.3], 0.045),
    slab('head', INK, [0.14, 0.08, 0.07], [0, 0.235, -0.41], 0.02),
  ];
  for (const s of [-1, 1]) {
    parts.push(
      slab('head', INK, [0.032, 0.05, 0.02], [s * 0.085, 0.05, -0.272]),
      slab('head', INK, [0.115, 0.024, 0.024], [s * 0.085, 0.098, -0.274], 0, s * 0.42),
      slab('head', INK, [0.03, 0.02, 0.018], [s * 0.08, -0.045, -0.27], 0, -s * 0.7),
      // Bulging out of the top corners.
      slab('head', INK, [0.27, 0.27, 0.2], [s * 0.225, 0.37, -0.17], 0.09),
      slab('head', WHITE, [0.225, 0.225, 0.13], [s * 0.225, 0.375, -0.235], 0.06),
      slab('head', HONEY, [0.125, 0.29, 0.16], [s * 0.215, 0.07, -0.285], 0.045, s * 0.16),
      slab('head', AMBER, [0.1, 0.27, 0.2], [s * 0.325, 0.12, 0.05], 0.04, s * 0.12),
    );
  }
  return parts;
}

function trunk(): RigPart[] {
  const parts = [
    slab('hips', GOLD, [0.42, 0.24, 0.34], [0, 0, 0], 0.07),
    slab('spine', GOLD, [0.4, 0.34, 0.31], [0, 0.08, 0.01], 0.07),
    slab('chest', GOLD, [0.7, 0.3, 0.42], [0, 0.02, 0.03], 0.1),
    slab('chest', GOLD, [0.96, 0.36, 0.48], [0, 0.2, 0.03], 0.13),
    // Traps where a neck would be, and a broad back.
    slab('chest', GOLD, [0.56, 0.16, 0.36], [0, 0.39, 0.04], 0.07),
    slab('chest', AMBER, [0.035, 0.44, 0.03], [0, 0.12, 0.262]),
    // The lines of the six-pack show between its bricks.
    slab(BELLY, LINE, [0.33, 0.36, 0.05], [0, 0, -0.145]),
  ];
  for (let row = 0; row < 3; row++) {
    for (const s of [-1, 1]) {
      parts.push(slab(BELLY, HONEY, [0.15 - row * 0.012, 0.105, 0.1], [s * (0.083 - row * 0.006), 0.12 - row * 0.12, -0.15], 0.035));
    }
  }
  for (const [joint, s] of [[PEC_L, -1], [PEC_R, 1]] as const) {
    parts.push(
      slab(joint, LINE, [0.4, 0.28, 0.1], [s * 0.01, -0.04, -0.17], 0.04),
      slab(joint, HONEY, [0.4, 0.3, 0.2], [s * 0.012, -0.02, -0.19], 0.08),
    );
  }
  return parts;
}

export function makeSuit(): ProceduralRig {
  const layout: SkeletonOverride = {
    hips: [null, 0, 0.75, 0], spine: ['hips', 0, 0.13, 0], chest: ['spine', 0, 0.25, 0],
    neck: ['chest', 0, 0.42, -0.06], head: ['neck', 0, 0, 0],
    [PEC_L]: ['chest', -0.215, 0.19, -0.06], [PEC_R]: ['chest', 0.215, 0.19, -0.06], [BELLY]: ['spine', 0, 0.06, 0],
  };
  const parts = [...hood(), ...trunk()];
  for (const side of ['L', 'R'] as const) {
    const s = side === 'L' ? -1 : 1;
    layout[`upperArm${side}`] = ['chest', s * 0.55, 0.25, 0];
    layout[`foreArm${side}`] = [`upperArm${side}`, 0, -0.38, 0];
    layout[`hand${side}`] = [`foreArm${side}`, 0, -0.36, 0];
    layout[`thigh${side}`] = ['hips', s * 0.17, -0.05, 0];
    layout[`shin${side}`] = [`thigh${side}`, 0, -SUIT_LEGS[0], 0];
    layout[`foot${side}`] = [`shin${side}`, 0, -SUIT_LEGS[1], 0];
    parts.push(
      slab(`upperArm${side}`, GOLD, [0.4, 0.4, 0.42], [0, 0, 0], 0.14),
      slab(`upperArm${side}`, HONEY, [0.31, 0.36, 0.34], [0, -0.22, -0.02], 0.11),
      slab(`foreArm${side}`, GOLD, [0.33, 0.27, 0.35], [0, -0.09, 0], 0.1),
      slab(`foreArm${side}`, GOLD, [0.25, 0.26, 0.27], [0, -0.25, 0], 0.07),
      ...scaleParts(fist(side, false), FISTS),
      slab(`thigh${side}`, GOLD, [0.33, 0.3, 0.37], [0, -0.09, 0], 0.1),
      slab(`thigh${side}`, GOLD, [0.24, 0.24, 0.27], [0, -0.27, 0], 0.07),
      slab(`shin${side}`, GOLD, [0.22, 0.2, 0.25], [0, -0.09, 0.015], 0.06),
      slab(`shin${side}`, GOLD, [0.15, 0.2, 0.17], [0, -0.22, 0], 0.04),
      slab(`foot${side}`, HONEY, [0.19, 0.1, 0.3], [0, -0.005, -0.06], 0.035),
    );
  }
  const rig = new ProceduralRig(parts, GOLD, layout);
  rig.root.scale.setScalar(SUIT_HEIGHT / MODEL_HEIGHT);
  return rig;
}
