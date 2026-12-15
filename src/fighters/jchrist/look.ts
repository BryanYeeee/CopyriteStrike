// J Christ's costume: ivory robe, burgundy mantle, shoulder-length hair, short beard, sandals
// (docs/j-christ-kit.md §11). Original design. No emblem, no halo on the model.
import type { RigPart } from '../../presentation/ProceduralRig';
import { robedParts } from '../../presentation/robedParts';

export const JCHRIST_COLORS = {
  skin: 0xa87a56,
  hair: 0x35261b,
  robe: 0xf0e6d0,
  robeShade: 0xdccfb2,
  belt: 0xc08a2e,
  mantle: 0x7d1128,
  gold: 0xf2c14e,
  sole: 0x6a4a2a,
  strap: 0x4a3220,
} as const;

const C = JCHRIST_COLORS;

export function jchristParts(): RigPart[] {
  return [
    ...robedParts(C),
    // Short full beard under the jaw and at the cheeks.
    { joint: 'head', color: C.hair, size: [0.2, 0.09, 0.1], at: [0, -0.01, -0.1] },
    { joint: 'head', color: C.hair, size: [0.04, 0.13, 0.1], at: [-0.1, 0.04, -0.1] },
    { joint: 'head', color: C.hair, size: [0.04, 0.13, 0.1], at: [0.1, 0.04, -0.1] },
  ];
}
