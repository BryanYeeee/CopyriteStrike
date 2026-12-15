// Spidass's costume: hood, visor, scarf, forearm line-launchers, teal accent lines
// (docs/visual-direction.md §10). Original design; no emblems or web patterns.
import { bodyParts, type RigPart } from '../../presentation/ProceduralRig';
import type { JointName } from '../../presentation/pose';
import { PALETTE } from '../../render/atmosphere';

export function spidassParts(): RigPart[] {
  const { suit, accent, scarf, gunmetal } = PALETTE;
  const solid = (
    joint: JointName, color: number, size: RigPart['size'], at: RigPart['at'],
    rotate?: RigPart['rotate'],
  ): RigPart => ({ joint, color, size, at, rotate });
  const glow = (joint: JointName, size: RigPart['size'], at: RigPart['at']): RigPart => ({
    joint, color: accent, size, at, glow: true,
  });

  const parts: RigPart[] = [
    ...bodyParts(suit),
    // Hood: a crown, a back and a peak around the head.
    solid('head', suit, [0.28, 0.09, 0.3], [0, 0.245, 0.005]),
    solid('head', suit, [0.28, 0.25, 0.07], [0, 0.11, 0.13]),
    solid('head', suit, [0.29, 0.05, 0.07], [0, 0.215, -0.15], [-0.35, 0, 0]),
    // One wide visor slit on the −z face.
    glow('head', [0.22, 0.045, 0.02], [0, 0.135, -0.133]),
    // Spine line down the back.
    glow('chest', [0.035, 0.3, 0.015], [0, 0.13, 0.125]),
    glow('spine', [0.035, 0.22, 0.015], [0, 0.1, 0.098]),
    // Scarf: a wrap at the neck and a long tail with teal tips.
    solid('neck', scarf, [0.3, 0.11, 0.28], [0, 0.01, 0]),
    solid('scarf1', scarf, [0.15, 0.27, 0.035], [0, -0.12, 0]),
    solid('scarf2', scarf, [0.13, 0.27, 0.03], [0, -0.12, 0]),
    solid('scarf3', scarf, [0.11, 0.2, 0.025], [0, -0.09, 0]),
    glow('scarf3', [0.11, 0.07, 0.03], [0, -0.22, 0]),
  ];

  for (const [side, x] of [['L', -1], ['R', 1]] as const) {
    parts.push(
      glow(`upperArm${side}`, [0.014, 0.28, 0.03], [x * 0.06, -0.16, 0]),
      // Line launcher.
      solid(`foreArm${side}`, gunmetal, [0.15, 0.22, 0.15], [0, -0.18, 0]),
      solid(`foreArm${side}`, gunmetal, [0.08, 0.09, 0.05], [0, -0.22, -0.095]),
      glow(`foreArm${side}`, [0.045, 0.045, 0.02], [0, -0.26, -0.122]),
      glow(`thigh${side}`, [0.014, 0.4, 0.03], [x * 0.08, -0.22, 0]),
      glow(`shin${side}`, [0.014, 0.36, 0.03], [x * 0.065, -0.21, 0]),
      solid(`foot${side}`, gunmetal, [0.115, 0.025, 0.26], [0, -0.045, -0.06]),
    );
  }
  return parts;
}
