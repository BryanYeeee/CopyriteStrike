// The same cut as J Christ's robe, with jade silk, an ink sash and a folding fan.
import type { RigPart } from '../../presentation/ProceduralRig';
import { robedParts } from '../../presentation/robedParts';

export const GOLD = 0xf2c14e;
const C = {
  skin: 0xfff2df,
  lining: 0x234938,
  hair: 0x271e26,
  robe: 0x448566,
  robeShade: 0x30644f,
  belt: 0xc08a2e,
  mantle: 0x18393a,
  gold: GOLD,
  sole: 0x523731,
  strap: 0x31222a,
};

export function avatarParts(): RigPart[] {
  const parts = robedParts(C);
  parts.push(
    // A low knot and a gold pin across the back, visible from the chase camera.
    { joint: 'head', color: C.hair, size: [0.18, 0.115, 0.13], at: [0, 0.242, 0.142] },
    { joint: 'head', color: C.belt, size: [0.37, 0.022, 0.025], at: [0, 0.222, 0.204] },
    { joint: 'head', color: GOLD, size: [0.058, 0.058, 0.025], at: [0, 0.222, 0.221], rotate: [0, 0, Math.PI / 4] },
    // A narrow brow band, raised crest and two brush strokes on the porcelain face.
    { joint: 'head', color: C.belt, size: [0.27, 0.026, 0.025], at: [0, 0.219, -0.133] },
    { joint: 'head', color: GOLD, size: [0.065, 0.075, 0.023], at: [0, 0.236, -0.151], glow: true },
    { joint: 'head', color: 0x982333, size: [0.04, 0.012, 0.01], at: [0, 0.053, -0.126] },
    // A pale inner collar tucked under the diagonal stole.
    { joint: 'chest', color: 0xf0e6d0, size: [0.052, 0.25, 0.012], at: [-0.06, 0.193, -0.142], rotate: [0, 0, 0.56] },
  );

  for (const side of ['L', 'R'] as const) {
    const sign = side === 'L' ? -1 : 1;
    parts.push(
      { joint: 'head', color: C.hair, size: [0.055, 0.014, 0.01], at: [sign * 0.058, 0.133, -0.126], rotate: [0, 0, sign * 0.12] },
      { joint: `foreArm${side}`, color: C.mantle, size: [0.112, 0.25, 0.112], at: [0, -0.133, 0] },
      { joint: `foreArm${side}`, color: C.belt, size: [0.116, 0.025, 0.116], at: [0, -0.255, 0] },
    );
  }

  // The ribs meet in the palm. Stagger the gold leaves in depth where they overlap.
  for (let i = -4; i <= 4; i++) {
    const angle = i * 0.23 + 0.54;
    const x = Math.sin(angle);
    const y = -Math.cos(angle);
    const raised = i % 2 === 0;
    parts.push(
      { joint: 'handR', color: C.strap, size: [0.014, 0.175, 0.012],
        at: [x * 0.0875, y * 0.0875 - 0.046, -0.032], rotate: [0, 0, angle] },
      { joint: 'handR', color: raised ? GOLD : C.belt, size: [0.053, 0.122, raised ? 0.022 : 0.017],
        at: [x * 0.146, y * 0.146 - 0.046, -0.032], rotate: [0, 0, angle] },
    );
  }
  return parts;
}
