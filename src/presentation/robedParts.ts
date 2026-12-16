// Shared cut for the long robe, shoulder mantle, hair and sandals.
import { bodyParts, type RigPart } from './ProceduralRig';
import type { JointName } from './pose';

interface RobeColors {
  skin: number;
  lining?: number;
  hair: number;
  robe: number;
  robeShade: number;
  belt: number;
  mantle: number;
  gold: number;
  sole: number;
  strap: number;
}

/** Which joints show skin; the rest are robe. */
const SKIN: ReadonlySet<JointName> = new Set([
  'neck', 'head', 'foreArmL', 'foreArmR', 'handL', 'handR',
  'footL', 'footR',
]);

export function robedParts(C: RobeColors): RigPart[] {
  function baseColor(joint: JointName): number {
    if (joint.startsWith('thigh') || joint.startsWith('shin')) return C.lining ?? C.skin;
    return SKIN.has(joint) ? C.skin : C.robe;
  }

  const solid = (
    joint: JointName, color: number, size: RigPart['size'], at: RigPart['at'],
    rotate?: RigPart['rotate'],
  ): RigPart => ({ joint, color, size, at, rotate });
  const glow = (joint: JointName, size: RigPart['size'], at: RigPart['at']): RigPart => ({
    joint, color: C.gold, size, at, glow: true,
  });

  const parts: RigPart[] = [
    // The divided skirt reveals the layer beneath as the legs move.
    ...bodyParts(C.robe).map((part) => ({ ...part, color: baseColor(part.joint) })),
    // Tunic: a wider chest, spine and hips.
    solid('chest', C.robe, [0.47, 0.32, 0.28], [0, 0.13, 0]),
    solid('spine', C.robe, [0.34, 0.25, 0.23], [0, 0.1, 0]),
    solid('hips', C.robe, [0.38, 0.19, 0.26], [0, 0, 0]),
    // Rope belt, with a tail at the hip.
    solid('spine', C.belt, [0.36, 0.05, 0.25], [0, 0.0, 0]),
    solid('hips', C.belt, [0.04, 0.22, 0.04], [0.13, -0.1, -0.135]),
    // Long skirt: panels front and back on the thigh and shin, so the hem swings with the stride.
    solid('hips', C.robeShade, [0.42, 0.14, 0.3], [0, -0.1, 0]),
    // Wide sleeves.
    solid('upperArmL', C.robeShade, [0.15, 0.3, 0.15], [0, -0.16, 0]),
    solid('upperArmR', C.robeShade, [0.15, 0.3, 0.15], [0, -0.16, 0]),
    // Hair: a crown, a long back slab and a side slab each side, down to the upper chest.
    solid('head', C.hair, [0.26, 0.05, 0.28], [0, 0.235, 0.005]),
    solid('head', C.hair, [0.28, 0.52, 0.07], [0, -0.04, 0.145]),
    solid('head', C.hair, [0.05, 0.4, 0.2], [-0.14, 0.01, 0.05]),
    solid('head', C.hair, [0.05, 0.4, 0.2], [0.14, 0.01, 0.05]),
    // Mantle: a stole from the right shoulder to the left hip, and its trailing end.
    solid('chest', C.mantle, [0.12, 0.5, 0.03], [-0.03, 0.04, -0.15], [0, 0, -0.5]),
    solid('chest', C.mantle, [0.16, 0.12, 0.3], [0.17, 0.27, 0], [0, 0, 0]),
    glow('chest', [0.13, 0.015, 0.31], [0.17, 0.335, 0]),
    solid('scarf1', C.mantle, [0.17, 0.27, 0.035], [0, -0.12, 0]),
    solid('scarf2', C.mantle, [0.15, 0.27, 0.03], [0, -0.12, 0]),
    solid('scarf3', C.mantle, [0.13, 0.2, 0.025], [0, -0.09, 0]),
    glow('scarf3', [0.13, 0.03, 0.03], [0, -0.21, 0]),
  ];

  for (const side of ['L', 'R'] as const) {
    parts.push(
      solid(`thigh${side}`, C.robe, [0.21, 0.46, 0.04], [0, -0.22, -0.105]),
      solid(`thigh${side}`, C.robe, [0.21, 0.46, 0.04], [0, -0.22, 0.105]),
      solid(`shin${side}`, C.robe, [0.18, 0.4, 0.04], [0, -0.19, -0.09]),
      solid(`shin${side}`, C.robe, [0.18, 0.4, 0.04], [0, -0.19, 0.09]),
      glow(`shin${side}`, [0.18, 0.025, 0.2], [0, -0.395, 0]), // a gold hem
      // Sandals: a sole and two thin straps, toes showing.
      solid(`foot${side}`, C.sole, [0.12, 0.03, 0.27], [0, -0.045, -0.06]),
      solid(`foot${side}`, C.strap, [0.125, 0.02, 0.03], [0, -0.02, -0.02]),
      solid(`foot${side}`, C.strap, [0.125, 0.02, 0.03], [0, -0.02, -0.1]),
    );
  }
  return parts;
}
