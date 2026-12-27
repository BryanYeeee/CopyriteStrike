// The Suit's body (§12): J blown up into a barrel of muscle, his face for a hood and F's scowling out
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

/** J's own head, stretched wide: it runs straight into the shoulders. */
function hood(): RigPart[] {
  const parts = [
    slab('head', GOLD, [0.88, 0.76, 0.7], [0, 0.04, 0.05], 0.2),
    slab('head', GOLD, [0.72, 0.36, 0.56], [0, 0.34, 0.05], 0.15),
    // The mouth he looks out of, and his face in it.
    slab('head', INK, [0.45, 0.27, 0.08], [0, 0.04, -0.29], 0.03),
    slab('head', SKIN, [0.38, 0.225, 0.06], [0, 0.035, -0.315]),
    slab('head', INK, [0.13, 0.018, 0.02], [0, -0.035, -0.347]),
    // J's muzzle hangs over it like a visor.
    slab('head', HONEY, [0.4, 0.13, 0.2], [0, 0.205, -0.36], 0.05),
    slab('head', INK, [0.14, 0.08, 0.07], [0, 0.24, -0.47], 0.02),
  ];
  for (const s of [-1, 1]) {
    parts.push(
      slab('head', INK, [0.032, 0.05, 0.02], [s * 0.085, 0.05, -0.347]),
      slab('head', INK, [0.115, 0.024, 0.024], [s * 0.085, 0.098, -0.349], 0, s * 0.42),
      slab('head', INK, [0.03, 0.02, 0.018], [s * 0.08, -0.045, -0.345], 0, -s * 0.7),
      // Bulging out of the top corners.
      slab('head', INK, [0.27, 0.27, 0.2], [s * 0.285, 0.42, -0.2], 0.09),
      slab('head', WHITE, [0.225, 0.225, 0.13], [s * 0.285, 0.425, -0.265], 0.06),
      slab('head', HONEY, [0.12, 0.28, 0.14], [s * 0.255, 0.07, -0.33], 0.045, s * 0.16),
      slab('head', AMBER, [0.03, 0.12, 0.03], [s * 0.36, 0.1, -0.29], 0.01, s * 0.3),
    );
  }
  return parts;
}

/** One big barrel from the shoulders to the seat of his pants: jacked, but J all the way round. */
function trunk(): RigPart[] {
  const parts = [
    slab('hips', GOLD, [0.88, 0.5, 0.66], [0, 0.05, 0.01], 0.17),
    slab('spine', GOLD, [0.96, 0.7, 0.7], [0, 0.09, 0.01], 0.17),
    slab('chest', GOLD, [1.04, 0.62, 0.68], [0, 0.03, 0.02], 0.17),
    slab('chest', GOLD, [1.12, 0.38, 0.62], [0, 0.22, 0.03], 0.17),
    // Shoulder blades, and the furrow of his spine.
    slab('chest', LINE, [0.03, 0.4, 0.03], [0, 0.1, 0.37]),
    slab('spine', LINE, [0.03, 0.34, 0.03], [0, 0.06, 0.36]),
    // The lines of the six-pack show between its bricks.
    slab(BELLY, LINE, [0.4, 0.4, 0.05], [0, 0, -0.35], 0.02),
  ];
  for (let row = 0; row < 3; row++) {
    for (const s of [-1, 1]) {
      parts.push(slab(BELLY, HONEY, [0.19 - row * 0.012, 0.12, 0.1], [s * (0.103 - row * 0.006), 0.135 - row * 0.135, -0.355], 0.04));
    }
  }
  for (const s of [-1, 1]) {
    parts.push(
      slab('chest', LINE, [0.27, 0.05, 0.05], [s * 0.25, 0.05, 0.355], 0.02, s * 0.35),
      slab('chest', HONEY, [0.32, 0.26, 0.12], [s * 0.25, 0.19, 0.33], 0.055, s * 0.2),
      // Ribs under his arms.
      slab('spine', LINE, [0.03, 0.03, 0.2], [s * 0.475, 0.16, -0.12], 0, 0, 0.3),
      slab('spine', LINE, [0.03, 0.03, 0.2], [s * 0.475, 0.07, -0.12], 0, 0, 0.3),
      // The cheeks.
      slab('hips', LINE, [0.35, 0.33, 0.2], [s * 0.19, -0.075, 0.275], 0.09),
      slab('hips', HONEY, [0.37, 0.35, 0.26], [s * 0.195, -0.045, 0.28], 0.12),
    );
  }
  parts.push(slab('hips', LINE, [0.03, 0.3, 0.05], [0, -0.03, 0.37]));
  for (const [joint, s] of [[PEC_L, -1], [PEC_R, 1]] as const) {
    parts.push(
      slab(joint, LINE, [0.44, 0.3, 0.1], [s * 0.01, -0.04, -0.27], 0.04),
      slab(joint, HONEY, [0.45, 0.32, 0.22], [s * 0.012, -0.02, -0.28], 0.09),
    );
  }
  return parts;
}

export function makeSuit(): ProceduralRig {
  const layout: SkeletonOverride = {
    hips: [null, 0, 0.75, 0], spine: ['hips', 0, 0.13, 0], chest: ['spine', 0, 0.25, 0],
    neck: ['chest', 0, 0.47, -0.03], head: ['neck', 0, 0, 0],
    [PEC_L]: ['chest', -0.215, 0.19, -0.06], [PEC_R]: ['chest', 0.215, 0.19, -0.06], [BELLY]: ['spine', 0, 0.06, 0],
  };
  const parts = [...hood(), ...trunk()];
  for (const side of ['L', 'R'] as const) {
    const s = side === 'L' ? -1 : 1;
    layout[`upperArm${side}`] = ['chest', s * 0.64, 0.22, 0];
    layout[`foreArm${side}`] = [`upperArm${side}`, 0, -0.38, 0];
    layout[`hand${side}`] = [`foreArm${side}`, 0, -0.36, 0];
    layout[`thigh${side}`] = ['hips', s * 0.24, -0.07, 0];
    layout[`shin${side}`] = [`thigh${side}`, 0, -SUIT_LEGS[0], 0];
    layout[`foot${side}`] = [`shin${side}`, 0, -SUIT_LEGS[1], 0];
    parts.push(
      slab(`upperArm${side}`, GOLD, [0.4, 0.4, 0.42], [0, 0, 0], 0.14),
      slab(`upperArm${side}`, HONEY, [0.31, 0.36, 0.34], [0, -0.22, -0.02], 0.11),
      slab(`foreArm${side}`, GOLD, [0.33, 0.27, 0.35], [0, -0.09, 0], 0.1),
      slab(`foreArm${side}`, GOLD, [0.25, 0.26, 0.27], [0, -0.25, 0], 0.07),
      ...scaleParts(fist(side, false), FISTS),
      slab(`thigh${side}`, GOLD, [0.42, 0.34, 0.48], [0, -0.07, 0], 0.13),
      slab(`thigh${side}`, GOLD, [0.3, 0.26, 0.34], [0, -0.26, 0], 0.09),
      slab(`shin${side}`, GOLD, [0.26, 0.22, 0.29], [0, -0.09, 0.025], 0.08),
      slab(`shin${side}`, GOLD, [0.17, 0.2, 0.19], [0, -0.22, 0], 0.05),
      slab(`foot${side}`, HONEY, [0.19, 0.1, 0.3], [0, -0.005, -0.06], 0.035),
    );
  }
  const rig = new ProceduralRig(parts, GOLD, layout);
  rig.root.scale.setScalar(SUIT_HEIGHT / MODEL_HEIGHT);
  return rig;
}
