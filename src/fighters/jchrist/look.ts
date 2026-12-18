// J Christ's one-shoulder robe. The portrait and the in-game model use the same parts.
import { bodyParts, type RigPart } from '../../presentation/ProceduralRig';

export const JCHRIST_COLORS = {
  skin: 0xa87a56,
  skinLight: 0xb58661,
  hair: 0x35261b,
  locks: 0x523426,
  highlights: 0x70462e,
  robe: 0xf0e6d0,
  light: 0xfff8e7,
  robeShade: 0xdccfb2,
  lining: 0xbca989,
  belt: 0xc08a2e,
  mantle: 0x7d1128,
  velvet: 0xa12936,
  gold: 0xf2c14e,
  sole: 0x6a4a2a,
  strap: 0x4a3220,
} as const;

const C = JCHRIST_COLORS;
const SIDES = ['L', 'R'] as const;

function box(
  joint: RigPart['joint'], color: number, size: RigPart['size'], at: RigPart['at'],
  tilt = 0,
): RigPart {
  return { joint, color, size, at, rotate: [0, 0, tilt], glow: color === C.gold };
}

function head(): RigPart[] {
  const parts = [
    box('head', C.hair, [0.275, 0.28, 0.22], [0, 0.115, 0.049]),
    box('head', C.hair, [0.25, 0.39, 0.08], [0, -0.005, 0.127]),
    box('head', C.hair, [0.21, 0.072, 0.107], [0, 0.002, -0.097]),
    box('head', C.locks, [0.116, 0.05, 0.035], [0, -0.021, -0.141]),
    box('head', C.skinLight, [0.034, 0.045, 0.03], [0, 0.091, -0.13]),
  ];
  for (const s of [-1, 1]) {
    parts.push(
      // Centre part, swept temples and staggered locks down to the shoulders.
      box('head', C.locks, [0.15, 0.064, 0.29], [s * 0.067, 0.24, 0.003], -s * 0.22),
      box('head', C.highlights, [0.111, 0.019, 0.25], [s * 0.081, 0.265, 0.006], -s * 0.22),
      box('head', C.locks, [0.067, 0.18, 0.212], [s * 0.134, 0.155, -0.026], s * 0.27),
      box('head', C.hair, [0.071, 0.206, 0.185], [s * 0.145, 0.036, -0.015], -s * 0.14),
      box('head', C.locks, [0.056, 0.145, 0.136], [s * 0.155, -0.02, -0.023], s * 0.46),
      box('head', C.locks, [0.078, 0.35, 0.106], [s * 0.115, 0.039, 0.122], s * 0.18),
      box('head', C.highlights, [0.034, 0.185, 0.04], [s * 0.126, 0.092, 0.163], s * 0.18),
      box('head', C.hair, [0.083, 0.157, 0.091], [s * 0.151, -0.092, 0.106], s * 0.55),
      box('head', C.locks, [0.063, 0.27, 0.051], [s * 0.05, -0.036, 0.159], -s * 0.15),
      // Brows, eyes, sideburns and a split moustache.
      box('head', C.hair, [0.078, 0.018, 0.013], [s * 0.055, 0.155, -0.128], s * 0.08),
      box('head', C.hair, [0.045, 0.019, 0.012], [s * 0.054, 0.126, -0.127]),
      box('head', C.hair, [0.041, 0.105, 0.068], [s * 0.096, 0.049, -0.107], -s * 0.13),
      box('head', C.locks, [0.09, 0.026, 0.025], [s * 0.041, 0.051, -0.142], -s * 0.24),
    );
  }
  return parts;
}

function drape(): RigPart[] {
  return [
    // Ivory folds fan out from the shoulder over a narrow burgundy stole.
    box('chest', C.skinLight, [0.215, 0.136, 0.064], [-0.108, 0.185, -0.104], -0.06),
    box('chest', C.robe, [0.18, 0.389, 0.276], [0.137, 0.091, 0]),
    box('chest', C.robe, [0.188, 0.14, 0.305], [0.163, 0.237, 0]),
    box('chest', C.robeShade, [0.205, 0.52, 0.052], [0.052, 0.058, -0.123], -0.57),
    box('chest', C.robe, [0.141, 0.52, 0.048], [0.011, 0.075, -0.144], -0.65),
    box('chest', C.light, [0.048, 0.489, 0.028], [-0.018, 0.093, -0.163], -0.68),
    box('chest', C.mantle, [0.075, 0.51, 0.024], [0.077, 0.068, -0.17], -0.55),
    box('chest', C.belt, [0.014, 0.51, 0.025], [0.04, 0.09, -0.171], -0.55),
    box('chest', C.mantle, [0.107, 0.108, 0.34], [0.189, 0.262, 0], -0.1),
    box('chest', C.gold, [0.073, 0.073, 0.033], [0.165, 0.215, -0.19], Math.PI / 4),
    box('chest', C.mantle, [0.036, 0.036, 0.013], [0.165, 0.215, -0.21], Math.PI / 4),
    box('chest', C.robe, [0.247, 0.45, 0.04], [0.02, 0.045, 0.118], -0.66),
    // Keep the trailing end on the three animated mantle joints.
    box('scarf1', C.mantle, [0.141, 0.28, 0.044], [0.142, -0.12, 0], 0.14),
    box('scarf2', C.mantle, [0.168, 0.275, 0.04], [0.165, -0.12, 0], 0.06),
    box('scarf3', C.mantle, [0.22, 0.25, 0.034], [0.181, -0.105, 0], 0.15),
    box('scarf3', C.velvet, [0.066, 0.25, 0.041], [0.249, -0.095, 0], 0.15),
    box('scarf3', C.gold, [0.22, 0.022, 0.047], [0.196, -0.207, 0], 0.15),
    // Wraps overlap the chest and hips as the spine twists.
    box('spine', C.robeShade, [0.36, 0.151, 0.255], [0, 0.035, 0]),
    box('spine', C.robe, [0.398, 0.109, 0.293], [0, 0.044, 0], 0.21),
    box('spine', C.mantle, [0.398, 0.072, 0.31], [0, -0.016, 0]),
    box('spine', C.belt, [0.405, 0.023, 0.317], [0, -0.013, 0]),
    box('hips', C.robeShade, [0.426, 0.194, 0.297], [0, -0.043, 0]),
    box('hips', C.robe, [0.224, 0.323, 0.302], [-0.017, -0.132, 0], 0.52),
    box('hips', C.light, [0.058, 0.348, 0.311], [0.066, -0.156, 0], 0.66),
    box('hips', C.robe, [0.437, 0.105, 0.318], [0, -0.035, 0], 0.19),
    box('hips', C.light, [0.375, 0.052, 0.026], [-0.03, -0.066, -0.16], 0.32),
    box('hips', C.belt, [0.038, 0.227, 0.027], [-0.169, -0.026, -0.182], -0.18),
    box('hips', C.gold, [0.059, 0.059, 0.032], [-0.149, 0.082, -0.184], Math.PI / 4),
  ];
}

export function jchristParts(): RigPart[] {
  const parts = bodyParts(C.skin);
  for (const part of parts) {
    if (part.joint === 'hips' || part.joint.startsWith('thigh')) part.color = C.lining;
  }
  parts.push(...head(), ...drape());
  for (const side of SIDES) {
    const s = side === 'L' ? -1 : 1;
    const arm = `upperArm${side}` as const;
    const thigh = `thigh${side}` as const;
    const shin = `shin${side}` as const;
    const foot = `foot${side}` as const;
    parts.push(
      box(arm, side === 'L' ? C.skin : C.robe, [0.146, 0.19, 0.16], [0, -0.031, 0]),
      // Loose sleeves gathered low on the bare shoulder and high under the mantle.
      box(arm, C.robe, [0.176, 0.217, 0.206], [0, side === 'L' ? -0.185 : -0.087, 0], -s * 0.15),
      box(arm, C.robeShade, [0.185, 0.15, 0.228], [s * 0.018, -0.234, 0.008], s * 0.19),
      box(arm, C.light, [0.196, 0.058, 0.238], [s * 0.021, -0.24, 0.008], s * 0.32),
      box(arm, C.belt, [0.187, 0.018, 0.23], [s * 0.027, -0.282, 0.008], s * 0.19),
      box(`foreArm${side}`, C.skin, [0.11, 0.173, 0.11], [0, -0.076, 0]),
      // Each side of the skirt bends separately. Carry the folds around to the back.
      box(thigh, C.robeShade, [0.244, 0.471, 0.254], [0, -0.215, 0]),
      box(thigh, C.robe, [0.174, 0.429, 0.278], [s * 0.022, -0.226, 0], -s * 0.13),
      box(thigh, C.light, [0.072, 0.38, 0.284], [s * 0.076, -0.234, 0], s * 0.18),
      box(shin, C.robeShade, [0.293, 0.366, 0.236], [-s * 0.023, -0.162, s * 0.003]),
      box(shin, C.robe, [0.201, 0.393, 0.264], [-s * 0.013, -0.155, 0], -0.19),
      box(shin, C.light, [0.078, 0.321, 0.284], [s * 0.092, -0.171, 0], s * 0.19),
      box(shin, C.lining, [0.329, 0.06, 0.27], [0, -0.337, s * 0.002], -0.09),
      box(shin, C.gold, [0.332, 0.017, 0.273], [0, -0.349, s * 0.002], -0.09),
      box(foot, C.sole, [0.13, 0.033, 0.269], [0, -0.045, -0.06]),
      box(foot, C.strap, [0.119, 0.026, 0.043], [0, 0.04, -0.105]),
      box(foot, C.strap, [0.125, 0.034, 0.112], [0, 0.052, 0]),
    );
  }
  return parts;
}
