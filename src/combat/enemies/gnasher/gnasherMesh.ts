// The Gnasher's body parts, in each joint's own space: bones hang down −Y, faces look along +Z.
// Gaunt grey-violet hide, bony spurs, and a head that is nearly all mouth. No eyes.
import type { BufferGeometry } from 'three';
import { Armor } from '../Armor';

const hide = 0x6d5160, dark = 0x3a2733, raw = 0xa65a5f, bone = 0xe0d0ae, claw = 0x1b1319;
const gum = 0xb0122f, throat = 0x3d0412, tooth = 0xfff4d8, tongue = 0xf0506e, spit = 0xd9fff2;
/** Teeth, spit and tongues catch the light. */
export const gnasherGlow: ReadonlyMap<number, number> = new Map([[tooth, 1.25], [spit, 1.5], [tongue, 1.2]]);
export const gnasherColors = { hide, dark, bone, gum, tooth, tongue } as const;

export type GnasherPart =
  | 'pelvis' | 'chest' | 'head' | 'jaw' | 'tongue' | 'drool'
  | 'thigh' | 'shin' | 'foot' | 'upper' | 'forearm' | 'hand';

/** A fang from `(x, y, z)`, pointing up or down by `length`. */
function fang(part: Armor, x: number, y: number, z: number, length: number, width: number): void {
  const root: [number, number, number, number, number] = [y, width, width, z, x];
  const tip: [number, number, number, number, number] = [y + length, 0.002, 0.002, z + Math.abs(length) * 0.12, x * 0.97];
  part.plate(tooth, length > 0 ? [tip, root] : [root, tip], 4);
}

/** Teeth in a horseshoe round the mouth, the front ones longest. */
function fangs(part: Armor, y: number, sign: 1 | -1, count: number, wide: number, long: number, size: number): void {
  for (let i = 0; i < count; i++) {
    const a = ((i + 0.5) / count - 0.5) * Math.PI * 1.02;
    const front = Math.cos(a);
    const uneven = [1, 0.68, 1.18, 0.8][i % 4];
    fang(part, Math.sin(a) * wide, y, 0.02 + front * long, sign * size * (0.55 + 0.6 * front) * uneven, 0.019);
  }
}

export function gnasherParts(): Record<GnasherPart, BufferGeometry> {
  const make = () => new Armor(gnasherGlow);
  const pelvis = make(), chest = make(), head = make(), jaw = make();
  const licker = make(), drool = make(), thigh = make(), shin = make(), foot = make();
  const upper = make(), forearm = make(), hand = make();

  // Starved waist into a deep ribcage. Spine spurs run down the back (−Z).
  pelvis.plate(hide, [[0.3, 0.1, 0.085], [0.16, 0.095, 0.08], [0.02, 0.15, 0.11], [-0.07, 0.11, 0.09]], 7);
  pelvis.plate(raw, [[0.25, 0.06, 0.03, 0.07], [0.05, 0.08, 0.03, 0.09]], 5);
  chest.plate(hide, [[0.47, 0.09, 0.08], [0.39, 0.21, 0.13], [0.24, 0.215, 0.165, 0.02], [0.08, 0.15, 0.13], [-0.04, 0.095, 0.085]], 8);
  for (let i = 0; i < 4; i++) {
    const y = 0.32 - i * 0.075, w = 0.19 - i * 0.022;
    chest.plate(raw, [[y, w, 0.05, 0.13 - i * 0.012], [y - 0.034, w * 0.94, 0.05, 0.128 - i * 0.012]], 6);
  }
  for (let i = 0; i < 4; i++) {
    chest.plate(bone, [[0.43 - i * 0.115, 0.012, 0.03, -0.14], [0.395 - i * 0.115, 0.026, 0.045, -0.12], [0.35 - i * 0.115, 0.012, 0.02, -0.12]], 4);
  }
  for (let i = 0; i < 2; i++) pelvis.plate(bone, [[0.24 - i * 0.13, 0.01, 0.028, -0.1], [0.2 - i * 0.13, 0.024, 0.036, -0.085], [0.16 - i * 0.13, 0.01, 0.02, -0.085]], 4);
  for (const s of [-1, 1]) {
    chest.plate(hide, [[0.41, 0.055, 0.06, 0, s * 0.2], [0.33, 0.1, 0.1, 0, s * 0.225], [0.24, 0.05, 0.06, 0, s * 0.22]], 6);
    chest.plate(bone, [[0.47, 0.006, 0.006, -0.05, s * 0.25], [0.38, 0.034, 0.034, -0.03, s * 0.235]], 4);
  }

  // A smooth blind dome over a mouth that splits it ear to ear.
  head.plate(hide, [[0.1, 0.09, 0.085], [-0.06, 0.075, 0.075], [-0.15, 0.08, 0.075]].map(([y, w, d]) => [y, w, d, -0.07]), 7);
  head.plate(hide, [[0.3, 0.07, 0.035], [0.24, 0.125, 0.07], [0.1, 0.17, 0.115], [-0.06, 0.165, 0.125], [-0.18, 0.1, 0.08], [-0.24, 0.04, 0.035]], 9, 0, true, 0.09);
  head.plate(dark, [[0.22, 0.03, 0.012, -0.035], [0.06, 0.07, 0.03], [-0.12, 0.05, 0.02, -0.005]], 6, 0, true, 0.187);
  head.plate(gum, [[0.305, 0.075, 0.028], [0.22, 0.135, 0.034], [0.02, 0.165, 0.034], [-0.06, 0.12, 0.03]], 8, 0, true, 0.005);
  head.block(throat, 0, -0.03, 0.02, 0.22, 0.05, 0.16);
  fangs(head, -0.012, -1, 13, 0.142, 0.255, 0.125);

  // Hinged at the back; its own fangs point up inside the upper row.
  jaw.plate(hide, [[0.29, 0.05, 0.022], [0.22, 0.105, 0.038], [0.04, 0.15, 0.05], [-0.05, 0.1, 0.045]], 8, 0, true, -0.035);
  jaw.plate(gum, [[0.285, 0.055, 0.018], [0.21, 0.105, 0.025], [0.02, 0.135, 0.025], [-0.03, 0.09, 0.02]], 8, 0, true, 0);
  fangs(jaw, 0.008, 1, 11, 0.118, 0.235, 0.105);

  licker.plate(tongue, [[0.15, 0.036, 0.013], [0.07, 0.044, 0.018], [-0.02, 0.046, 0.02]], 6, 0, true, 0);
  for (const [x, length, z] of [[-0.07, 0.24, -0.03], [0.02, 0.34, 0], [0.085, 0.17, -0.04]]) {
    drool.plate(spit, [[0, 0.011, 0.011, z, x], [-length * 0.7, 0.004, 0.004, z, x], [-length * 0.88, 0.013, 0.013, z, x], [-length, 0.003, 0.003, z, x]], 5);
  }

  thigh.plate(hide, [[0.04, 0.07, 0.08], [-0.12, 0.092, 0.11], [-0.34, 0.058, 0.066], [-0.5, 0.05, 0.055]], 7);
  shin.plate(dark, [[0.035, 0.055, 0.062], [-0.1, 0.058, 0.07, -0.02], [-0.32, 0.034, 0.038], [-0.5, 0.036, 0.04]], 6);
  shin.plate(bone, [[0.05, 0.022, 0.03, 0.05], [-0.02, 0.036, 0.03, 0.05], [-0.1, 0.012, 0.014, 0.045]], 4);
  upper.plate(hide, [[0.04, 0.062, 0.066], [-0.12, 0.068, 0.076], [-0.32, 0.042, 0.046], [-0.46, 0.042, 0.046]], 7);
  forearm.plate(dark, [[0.03, 0.046, 0.05], [-0.13, 0.056, 0.06], [-0.36, 0.032, 0.034], [-0.5, 0.034, 0.036]], 6);
  // An elbow spur, pointing back out of the bend.
  forearm.plate(bone, [[0.14, 0.004, 0.004, 0.07], [0.02, 0.026, 0.026, 0.035], [-0.07, 0.01, 0.01, 0.045]], 4);

  // Long splayed toes and fingers, each ending in a claw that digs in.
  const paw = (part: Armor, toes: number, length: number, width: number) => {
    part.plate(dark, [[0.03, width * 0.7, 0.05], [-0.03, width, 0.085, 0.035], [-0.065, width * 0.9, 0.08, 0.035]], 6);
    for (let i = 0; i < toes; i++) {
      const x = (i / (toes - 1) - 0.5) * 2;
      const end = 0.08 + length * (1 - 0.18 * x * x);
      part.block(dark, x * width * 0.95, -0.045, 0.06 + length * 0.42, 0.03, 0.034, length * 0.8);
      part.plate(claw, [[end + 0.11, 0.002, 0.002], [end + 0.03, 0.017, 0.02], [end - 0.03, 0.017, 0.018]], 4, x * width * 1.05, true, -0.05);
    }
  };
  paw(foot, 3, 0.15, 0.062);
  paw(hand, 4, 0.17, 0.066);

  return {
    pelvis: pelvis.geometry(), chest: chest.geometry(), head: head.geometry(), jaw: jaw.geometry(),
    tongue: licker.geometry(), drool: drool.geometry(), thigh: thigh.geometry(), shin: shin.geometry(),
    foot: foot.geometry(), upper: upper.geometry(), forearm: forearm.geometry(), hand: hand.geometry(),
  };
}
