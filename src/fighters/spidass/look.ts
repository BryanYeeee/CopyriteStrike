// Spidass's field armor (docs/visual-direction.md §10).
import { bodyParts, type RigPart } from '../../presentation/ProceduralRig';
import type { JointName } from '../../presentation/pose';
import { PALETTE } from '../../render/atmosphere';

export const VISOR_BLUE = 0x159aff;
const shell = 0x313946;
const edge = 0x697684;
const black = 0x10141d;
const fabric = 0x272d38;

export function spidassParts(): RigPart[] {
  const { suit, gunmetal } = PALETTE;
  const solid = (
    joint: JointName, color: number, size: RigPart['size'], at: RigPart['at'],
    rotate?: RigPart['rotate'],
  ): RigPart => ({ joint, color, size, at, rotate });
  const glow = (
    joint: JointName, size: RigPart['size'], at: RigPart['at'], rotate?: RigPart['rotate'],
  ): RigPart => ({ joint, color: VISOR_BLUE, size, at, rotate, glow: true });

  const parts: RigPart[] = [
    ...bodyParts(suit),
    // Stepped helmet, inset visor and chin guard.
    solid('head', shell, [0.25, 0.18, 0.264], [0, 0.147, 0.006]),
    solid('head', suit, [0.214, 0.07, 0.234], [0, 0.232, 0.003]),
    solid('head', black, [0.254, 0.083, 0.03], [0, 0.133, -0.134]),
    glow('head', [0.252, 0.043, 0.014], [0, 0.135, -0.15]),
    solid('head', black, [0.254, 0.055, 0.051], [0, 0.109, 0.12]),
    glow('head', [0.112, 0.016, 0.012], [0, 0.111, 0.146]),
    solid('head', suit, [0.196, 0.086, 0.05], [0, 0.202, -0.119]),
    solid('head', black, [0.14, 0.104, 0.05], [0, 0.051, -0.115], [0.21, 0, 0]),
    // A high collar and a dark, blue-tipped tail on the existing scarf chain.
    solid('neck', black, [0.305, 0.111, 0.29], [0, 0.016, 0]),
    solid('neck', shell, [0.319, 0.027, 0.298], [0, 0.061, 0]),
    // Offset the tail toward the shoulder to keep the spine visible from behind.
    solid('scarf1', gunmetal, [0.106, 0.27, 0.035], [0.055, -0.12, 0]),
    solid('scarf2', gunmetal, [0.096, 0.172, 0.03], [0.055, -0.076, 0]),
    glow('scarf2', [0.096, 0.044, 0.032], [0.055, -0.18, 0]),

    // Breastplate above three shrinking abdominal plates.
    solid('chest', shell, [0.384, 0.18, 0.06], [0, 0.175, -0.123]),
    solid('chest', shell, [0.27, 0.076, 0.05], [0, 0.063, -0.119]),
    solid('chest', gunmetal, [0.206, 0.067, 0.048], [0, -0.013, -0.113]),
    solid('spine', shell, [0.18, 0.065, 0.04], [0, 0.148, -0.097]),
    solid('spine', shell, [0.155, 0.058, 0.037], [0, 0.078, -0.094]),
    glow('chest', [0.03, 0.29, 0.015], [0, 0.13, 0.125]),
    glow('spine', [0.03, 0.2, 0.015], [0, 0.109, 0.098]),

    // Belt, inset buckle and a spare cartridge case on one thigh.
    solid('hips', black, [0.368, 0.097, 0.251], [0, 0.085, 0]),
    solid('hips', edge, [0.117, 0.074, 0.033], [0, 0.085, -0.13]),
    solid('hips', suit, [0.074, 0.039, 0.018], [0, 0.085, -0.144]),
    solid('thighR', black, [0.168, 0.055, 0.189], [0, -0.191, 0]),
    solid('thighR', shell, [0.068, 0.192, 0.14], [0.108, -0.21, 0]),
    solid('thighR', gunmetal, [0.077, 0.049, 0.147], [0.11, -0.14, 0]),
  ];

  for (const [side, x] of [['L', -1], ['R', 1]] as const) {
    const arm = `upperArm${side}` as const;
    const forearm = `foreArm${side}` as const;
    const shin = `shin${side}` as const;
    const slope: RigPart['rotate'] = [0, 0, -x * 0.34];
    parts.push(
      solid('head', gunmetal, [0.039, 0.108, 0.039], [x * 0.089, 0.051, -0.119], slope),
      glow('head', [0.012, 0.024, 0.135], [x * 0.126, 0.141, -0.085]),
      // Piping follows the outer edges of the chest, leaving its centre plain.
      glow('chest', [0.017, 0.156, 0.014], [x * 0.163, 0.211, -0.155], [0, 0, -x * 0.15]),
      glow('chest', [0.017, 0.098, 0.014], [x * 0.112, 0.112, -0.156], [0, 0, -x * 1.04]),
      solid('chest', shell, [0.083, 0.235, 0.024], [x * 0.154, 0.146, 0.12]),
      glow('chest', [0.016, 0.144, 0.013], [x * 0.176, 0.203, 0.133]),
      solid('chest', gunmetal, [0.085, 0.038, 0.025], [x * 0.162, 0.046, -0.121], slope),
      solid('hips', shell, [0.093, 0.121, 0.069], [x * 0.125, 0.075, -0.124]),
      solid('hips', gunmetal, [0.098, 0.046, 0.076], [x * 0.125, 0.107, -0.128]),
      solid('hips', gunmetal, [0.077, 0.1, 0.143], [x * 0.184, 0.077, 0.022]),
      solid('hips', shell, [0.126, 0.112, 0.054], [x * 0.092, 0.076, 0.125]),
      solid('hips', gunmetal, [0.13, 0.035, 0.06], [x * 0.092, 0.107, 0.129]),

      // The seat slopes into the hamstrings, which follow the legs through a stride.
      { joint: 'hips', color: fabric, size: [0.264, 0.256, 0.36], bevel: 0.105,
        at: [x * 0.124, -0.078, 0.149], rotate: [0.6, x * 0.085, 0] },
      { joint: `thigh${side}`, color: suit, size: [0.178, 0.274, 0.236], bevel: 0.069,
        at: [0, -0.179, 0.064], rotate: [0.47, 0, 0] },

      // Two overlapping shoulder plates with raised studs and a luminous lower rim.
      solid(arm, gunmetal, [0.179, 0.089, 0.205], [x * 0.019, -0.117, 0], slope),
      solid(arm, shell, [0.212, 0.145, 0.243], [x * 0.017, -0.011, 0], slope),
      glow(arm, [0.216, 0.017, 0.248], [x * -0.006, -0.078, 0], slope),
      solid(arm, black, [0.055, 0.055, 0.057], [x * 0.101, 0.039, 0], [0, 0, Math.PI / 4]),
      glow(arm, [0.014, 0.136, 0.032], [x * 0.057, -0.24, 0]),
      // Armored line launcher with a recessed emitter and wrist cuff.
      solid(forearm, shell, [0.15, 0.221, 0.157], [0, -0.159, 0]),
      solid(forearm, gunmetal, [0.043, 0.179, 0.135], [x * 0.072, -0.135, 0]),
      solid(forearm, black, [0.094, 0.116, 0.05], [0, -0.21, -0.095]),
      glow(forearm, [0.044, 0.044, 0.016], [0, -0.239, -0.12]),
      glow(forearm, [0.144, 0.017, 0.151], [0, -0.272, 0]),
      solid(`hand${side}`, black, [0.111, 0.089, 0.116], [0, -0.037, 0]),

      glow(`thigh${side}`, [0.026, 0.4, 0.032], [x * 0.081, -0.22, 0.037]),
      solid(shin, shell, [0.148, 0.132, 0.092], [0, -0.022, -0.067]),
      solid(shin, gunmetal, [0.134, 0.207, 0.052], [0, -0.19, -0.058]),
      solid(shin, black, [0.141, 0.158, 0.155], [0, -0.349, 0]),
      glow(shin, [0.02, 0.352, 0.032], [x * 0.067, -0.21, 0.032]),
      solid(`foot${side}`, shell, [0.143, 0.083, 0.135], [0, 0, -0.125]),
      solid(`foot${side}`, black, [0.148, 0.028, 0.273], [0, -0.044, -0.06]),
    );
  }
  return parts;
}
