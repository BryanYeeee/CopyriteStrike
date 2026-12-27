// The pair's own figures: Flint, an ember-haired fencer in a long coat with a sword rack on
// his back, and Jorp, a stretchy mint pond-newt with magenta gills and a paddle tail.
import { bodyParts, ProceduralRig, type RigPart, type SkeletonOverride } from '../../../presentation/ProceduralRig';
import { F_HEIGHT, J_BODY } from '../duo/formation';

const INK = 0x1c1a26;
const SKIN = 0xa8694a, COAT = 0x323a55, LINING = 0x4c5780, SASH = 0xd8404e, TROUSER = 0xe4d6ba;
const LEATHER = 0x5b3728, HAIR = 0xff7a2e, SHAVED = 0x7d3c1f, LENS = 0x3fd0c8, BRASS = 0xd8a444, WOOD = 0x7b4b2d;
const MINT = 0x58dcb0, DEEP = 0x1f9c86, CREAM = 0xf3f0cf, GILL = 0xe8468f, BLUSH = 0xff9fb4, GLINT = 0xffffff;
const SIDES = ['L', 'R'] as const;

type V3 = [number, number, number];

function part(joint: RigPart['joint'], color: number, size: V3, at: V3, rotate?: V3, bevel?: number): RigPart {
  return { joint, color, size, at, rotate, bevel };
}

export function makeF(): ProceduralRig {
  const parts = bodyParts(SKIN);
  for (const p of parts) {
    if (p.joint === 'spine' || p.joint === 'chest') p.color = COAT;
    if (p.joint === 'hips') p.color = TROUSER;
    if (p.joint.startsWith('foot')) p.color = INK;
    if (p.joint === 'handR') {
      p.size = [0.096, 0.12, 0.102];
      p.at = [0, -0.06, 0];
    }
  }
  parts.push(
    // A swept crest over shaved sides, with goggles pushed up on the brow.
    part('head', SHAVED, [0.25, 0.1, 0.27], [0, 0.215, 0.005]),
    part('head', HAIR, [0.13, 0.13, 0.31], [0, 0.29, -0.005], [0.16, 0, 0]),
    part('head', HAIR, [0.1, 0.12, 0.2], [0, 0.315, 0.13], [-0.5, 0, 0]),
    part('head', HAIR, [0.11, 0.26, 0.08], [0, 0.17, 0.155], [0.18, 0, 0]),
    part('head', LEATHER, [0.268, 0.036, 0.285], [0, 0.193, 0]),
    part('head', INK, [0.07, 0.014, 0.01], [0.012, 0.032, -0.128], [0, 0, 0.12]),
    part('head', SKIN, [0.036, 0.06, 0.04], [0, 0.082, -0.135]),
    part('neck', SASH, [0.25, 0.085, 0.24], [0, 0.015, 0]),
    // Long coat: lapels, buttons, a sash and two split tails.
    part('chest', COAT, [0.44, 0.32, 0.26], [0, 0.12, 0]),
    part('chest', LINING, [0.075, 0.27, 0.02], [-0.068, 0.12, -0.134], [0, 0, 0.24]),
    part('chest', LINING, [0.075, 0.27, 0.02], [0.068, 0.12, -0.134], [0, 0, -0.24]),
    part('spine', COAT, [0.35, 0.25, 0.235], [0, 0.08, 0]),
    part('spine', BRASS, [0.026, 0.026, 0.02], [0.05, 0.13, -0.12]),
    part('spine', BRASS, [0.026, 0.026, 0.02], [0.05, 0.06, -0.12]),
    part('hips', SASH, [0.365, 0.085, 0.25], [0, 0.07, 0]),
    part('hips', SASH, [0.06, 0.2, 0.03], [-0.13, -0.05, -0.128], [0, 0, -0.14]),
    // The sword rack: a wooden frame with brass rails.
    part('chest', WOOD, [0.36, 0.07, 0.13], [0, 0.27, 0.2]),
    part('chest', WOOD, [0.32, 0.07, 0.12], [0, -0.1, 0.2]),
    part('chest', LEATHER, [0.26, 0.32, 0.07], [0, 0.08, 0.17]),
    part('chest', BRASS, [0.38, 0.022, 0.14], [0, 0.236, 0.2]),
  );
  for (const side of SIDES) {
    const s = side === 'L' ? -1 : 1;
    parts.push(
      part('head', BRASS, [0.098, 0.08, 0.03], [s * 0.062, 0.2, -0.145]),
      part('head', LENS, [0.07, 0.054, 0.03], [s * 0.062, 0.2, -0.153]),
      part('head', INK, [0.028, 0.042, 0.012], [s * 0.058, 0.115, -0.127]),
      part('head', HAIR, [0.062, 0.017, 0.014], [s * 0.06, 0.155, -0.129], [0, 0, s * 0.2]),
      part('chest', WOOD, [0.04, 0.44, 0.06], [s * 0.16, 0.085, 0.2]),
      part('hips', COAT, [0.17, 0.4, 0.035], [s * 0.095, -0.17, 0.135], [-0.12, 0, s * 0.07]),
      part(`upperArm${side}`, COAT, [0.14, 0.27, 0.145], [0, -0.1, 0]),
      part(`upperArm${side}`, LINING, [0.15, 0.045, 0.155], [0, -0.225, 0]),
      part(`foreArm${side}`, LEATHER, [0.108, 0.15, 0.108], [0, -0.19, 0]),
      part(`thigh${side}`, TROUSER, [0.17, 0.4, 0.185], [0, -0.19, 0]),
      part(`shin${side}`, LEATHER, [0.142, 0.32, 0.152], [0, -0.26, 0]),
      part(`shin${side}`, BRASS, [0.148, 0.026, 0.158], [0, -0.14, 0]),
      part(`foot${side}`, INK, [0.135, 0.09, 0.27], [0, 0, -0.05]),
    );
  }
  const rig = new ProceduralRig(parts, HAIR);
  rig.root.scale.setScalar(F_HEIGHT / 1.93);
  return rig;
}

/** J's arm, for the elastic punch: segment lengths and how far the fist swells. */
export const J_ARM = { upper: 0.29, fore: 0.27, fist: 1, punch: 6 };

export function makeJ(): ProceduralRig {
  const layout: SkeletonOverride = {
    hips: [null, 0, 0.5, 0], chest: ['spine', 0, 0.2, 0], head: ['neck', 0, 0.03, 0],
  };
  const parts = [
    // A pear body with a cream belly, under a wide flat head.
    part('hips', MINT, [0.62, 0.46, 0.52], [0, 0.1, 0.02], undefined, 0.15),
    part('chest', MINT, [0.56, 0.52, 0.47], [0, 0.08, 0], undefined, 0.15),
    part('hips', CREAM, [0.44, 0.44, 0.08], [0, 0.12, -0.225], undefined, 0.035),
    part('chest', CREAM, [0.42, 0.34, 0.08], [0, 0.0, -0.211], undefined, 0.035),
    part('head', MINT, [0.88, 0.4, 0.6], [0, 0.2, -0.04], undefined, 0.16),
    part('head', CREAM, [0.72, 0.13, 0.52], [0, 0.045, -0.055], undefined, 0.06),
    part('head', INK, [0.4, 0.018, 0.02], [0, 0.108, -0.336]),
    part('head', DEEP, [0.13, 0.03, 0.12], [-0.1, 0.395, 0.02], undefined, 0.014),
    part('head', DEEP, [0.09, 0.03, 0.08], [0.09, 0.395, 0.1], undefined, 0.014),
    // The paddle tail.
    part('hips', MINT, [0.14, 0.16, 0.3], [0, -0.02, 0.35], [-0.2, 0, 0], 0.05),
    part('hips', DEEP, [0.045, 0.32, 0.36], [0, 0.07, 0.56], [-0.45, 0, 0], 0.02),
  ];
  for (const side of SIDES) {
    const s = side === 'L' ? -1 : 1;
    layout[`thigh${side}`] = ['hips', s * 0.19, -0.02, 0];
    layout[`shin${side}`] = [`thigh${side}`, 0, -0.23, 0];
    layout[`foot${side}`] = [`shin${side}`, 0, -0.2, 0];
    layout[`upperArm${side}`] = ['chest', s * 0.32, 0.17, 0];
    layout[`foreArm${side}`] = [`upperArm${side}`, 0, -J_ARM.upper, 0];
    layout[`hand${side}`] = [`foreArm${side}`, 0, -J_ARM.fore, 0];
    parts.push(
      part('head', INK, [0.075, 0.1, 0.05], [s * 0.3, 0.235, -0.325], undefined, 0.022),
      part('head', GLINT, [0.026, 0.03, 0.02], [s * 0.288, 0.262, -0.348]),
      part('head', BLUSH, [0.1, 0.045, 0.03], [s * 0.3, 0.14, -0.33], undefined, 0.013),
      part('head', INK, [0.018, 0.045, 0.02], [s * 0.203, 0.12, -0.334], [0, 0, -s * 0.5]),
      part(`thigh${side}`, MINT, [0.17, 0.26, 0.18], [0, -0.11, 0], undefined, 0.05),
      part(`shin${side}`, MINT, [0.14, 0.23, 0.15], [0, -0.1, 0], undefined, 0.045),
      part(`foot${side}`, DEEP, [0.25, 0.08, 0.32], [0, 0, -0.08], undefined, 0.035),
      part(`upperArm${side}`, MINT, [0.135, 0.34, 0.14], [0, -0.14, 0], undefined, 0.045),
      part(`foreArm${side}`, MINT, [0.115, 0.31, 0.12], [0, -0.135, 0], undefined, 0.04),
      part(`hand${side}`, DEEP, [0.15, 0.05, 0.155], [0, 0.015, 0], undefined, 0.02),
      part(`hand${side}`, MINT, [0.23, 0.18, 0.21], [0, -0.08, 0], undefined, 0.06),
    );
    // Three round finger pads, and three feathery gills behind the cheek.
    for (let i = -1; i <= 1; i++) {
      const angle = s * (0.2 + 0.42 * i);
      parts.push(
        part(`hand${side}`, CREAM, [0.062, 0.09, 0.14], [i * 0.073, -0.155, -0.01], undefined, 0.028),
        part('head', GILL, [0.27, 0.055, 0.06], [s * 0.53, 0.25 + 0.115 * i, 0.09], [0, -s * 0.35, angle], 0.025),
        part('head', BLUSH, [0.1, 0.095, 0.045], [s * (0.655 - 0.02 * i * i), 0.27 + 0.17 * i, 0.135], [0, -s * 0.35, angle], 0.02),
      );
    }
  }
  const rig = new ProceduralRig(parts, GILL, layout);
  rig.root.scale.setScalar(J_BODY.standingHeight / 1.52);
  return rig;
}
