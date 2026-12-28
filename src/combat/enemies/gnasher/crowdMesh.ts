// A Gnasher in a few hundred triangles, for the crowd: the same build and colours as
// `gnasherMesh.ts`, joint by joint in the order `crowdPoses.ts` bakes them.
import type { BufferGeometry } from 'three';
import { Armor, armorMesh } from '../Armor';
import { gnasherColors as c, gnasherGlow } from './gnasherMesh';

export function crowdMesh(): BufferGeometry {
  const parts = new Map<number, Armor>();
  const joint = (i: number): Armor => {
    const part = new Armor(gnasherGlow, true);
    parts.set(i, part);
    return part;
  };
  joint(0).plate(c.hide, [[0.3, 0.1, 0.085], [0.02, 0.15, 0.11], [-0.07, 0.11, 0.09]], 5);
  const chest = joint(1);
  chest.plate(c.hide, [[0.47, 0.1, 0.09], [0.3, 0.3, 0.17], [-0.04, 0.095, 0.085]], 6);
  chest.plate(c.bone, [[0.46, 0.012, 0.03, -0.15], [0.3, 0.02, 0.05, -0.17], [0.02, 0.012, 0.02, -0.12]], 3);

  const head = joint(2);
  head.plate(c.hide, [[0.3, 0.07, 0.035], [0.1, 0.17, 0.115], [-0.24, 0.05, 0.05]], 6, 0, true, 0.09);
  head.plate(c.gum, [[0.31, 0.08, 0.03], [0.0, 0.17, 0.034]], 5, 0, true, 0);
  const jaw = joint(3);
  jaw.plate(c.hide, [[0.29, 0.05, 0.022], [0.04, 0.15, 0.05], [-0.05, 0.1, 0.045]], 5, 0, true, -0.035);
  const teeth = (part: Armor, count: number, wide: number, long: number, size: number): void => {
    for (let i = 0; i < count; i++) {
      const a = ((i + 0.5) / count - 0.5) * Math.PI * 0.9;
      const x = Math.sin(a) * wide, z = 0.02 + Math.cos(a) * long;
      const root: [number, number, number, number, number] = [0, 0.032, 0.032, z, x];
      const tip: [number, number, number, number, number] = [size, 0.003, 0.003, z, x];
      part.plate(c.tooth, size > 0 ? [tip, root] : [root, tip], 3);
    }
  };
  teeth(head, 6, 0.142, 0.255, -0.12);
  teeth(jaw, 4, 0.118, 0.235, 0.1);
  for (let i = 4; i < 7; i++) joint(i).plate(c.tongue, [[0.15, 0.036, 0.015], [-0.02, 0.046, 0.02]], 4, 0, true, 0);

  for (let limb = 0; limb < 4; limb++) {
    const hind = limb < 2, at = 7 + limb * 3;
    joint(at).plate(c.hide, hind
      ? [[0.04, 0.07, 0.08], [-0.12, 0.092, 0.11], [-0.5, 0.05, 0.055]]
      : [[0.04, 0.062, 0.066], [-0.12, 0.068, 0.076], [-0.46, 0.042, 0.046]], 4);
    joint(at + 1).plate(c.dark, [[0.035, 0.055, 0.062], [-0.5, 0.036, 0.04]], 4);
    // Tapered to a point, so a flung one shows claws.
    joint(at + 2).plate(c.dark, [[0.36, 0.01, 0.006], [0.1, hind ? 0.075 : 0.09, 0.03], [-0.06, 0.04, 0.03]], 4, 0, true, -0.03);
  }
  return armorMesh(parts);
}
