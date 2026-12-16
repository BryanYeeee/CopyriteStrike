// The same cut as J Christ's robe, with jade silk, an ink sash and a folding fan.
import type { RigPart } from '../../presentation/ProceduralRig';
import { robedParts } from '../../presentation/robedParts';

export const GOLD = 0xf2c14e;
const C = {
  skin: 0xfff2df,
  lining: 0x102f21,
  hair: 0x271e26,
  robe: 0x508769,
  robeShade: 0x2e573a,
  belt: 0xc08a2e,
  mantle: 0x18393a,
  gold: GOLD,
  sole: 0x523731,
  strap: 0x31222a,
};

export function avatarParts(): RigPart[] {
  const parts = robedParts(C);
  for (const part of parts) {
    if (part.joint.startsWith('upperArm')) part.color = 0x807635;
    if (part.joint.startsWith('thigh') || part.joint.startsWith('shin')) {
      part.color = C.lining;
      part.glow = false;
      // Bring the lining to the centre seam without widening the outer folds.
      const inset = part.joint.startsWith('thigh') ? 0.028 : 0.062;
      part.size[0] += inset;
      part.at[0] += (part.joint.endsWith('L') ? 1 : -1) * inset / 2;
    }
    if (part.color === C.belt) part.color = C.lining;
    if (part.joint.startsWith('foot') && part.color === C.skin) part.color = C.sole;
  }

  // A half-open gold fan sits just above the brow.
  for (let i = -5; i <= 5; i++) {
    const angle = i * Math.PI / 11;
    parts.push({
      joint: 'head', color: i % 2 ? 0xe4ad43 : 0xffda72, size: [0.052, 0.16, i % 2 ? 0.022 : 0.026],
      at: [-Math.sin(angle) * 0.08, 0.211 + Math.cos(angle) * 0.08, -0.13], rotate: [0, 0, angle],
    });
  }
  parts.push(
    // A low knot and a gold pin across the back, visible from the chase camera.
    { joint: 'head', color: C.hair, size: [0.18, 0.115, 0.13], at: [0, 0.242, 0.142] },
    { joint: 'head', color: C.belt, size: [0.37, 0.022, 0.025], at: [0, 0.222, 0.204] },
    { joint: 'head', color: GOLD, size: [0.058, 0.058, 0.025], at: [0, 0.222, 0.221], rotate: [0, 0, Math.PI / 4] },
    { joint: 'head', color: C.belt, size: [0.33, 0.022, 0.025], at: [0, 0.21, -0.148] },
    { joint: 'head', color: GOLD, size: [0.046, 0.059, 0.023], at: [0, 0.216, -0.166] },
    { joint: 'head', color: 0x982333, size: [0.04, 0.012, 0.01], at: [0, 0.053, -0.126] },
    // Crossed collar, broad sash and a short apron over the split skirt.
    { joint: 'chest', color: 0x978433, size: [0.052, 0.25, 0.012], at: [-0.06, 0.193, -0.142], rotate: [0, 0, 0.56] },
    { joint: 'spine', color: C.lining, size: [0.39, 0.13, 0.34], at: [0, 0.046, 0] },
    { joint: 'hips', color: C.mantle, size: [0.31, 0.25, 0.024], at: [0, -0.092, -0.166] },
    { joint: 'hips', color: C.robe, size: [0.25, 0.22, 0.014], at: [0, -0.088, -0.182] },
  );

  for (const side of ['L', 'R'] as const) {
    const sign = side === 'L' ? -1 : 1;
    parts.push(
      { joint: 'head', color: 0xb42e25, size: [0.084, 0.026, 0.009], at: [sign * 0.063, 0.151, -0.126], rotate: [0, 0, sign * 0.28] },
      { joint: 'head', color: C.hair, size: [0.06, 0.014, 0.01], at: [sign * 0.058, 0.133, -0.132], rotate: [0, 0, sign * 0.12] },
      { joint: `upperArm${side}`, color: C.robeShade, size: [0.17, 0.1, 0.19], at: [0, -0.012, 0] },
      { joint: `foreArm${side}`, color: C.mantle, size: [0.112, 0.25, 0.112], at: [0, -0.133, 0] },
      { joint: `foreArm${side}`, color: C.belt, size: [0.116, 0.025, 0.116], at: [0, -0.255, 0] },
      // The outside folds flare from hip to hem and bend at the knee.
      { joint: `thigh${side}`, color: C.robeShade, size: [0.136, 0.45, 0.263], at: [sign * 0.101, -0.23, 0], rotate: [0, 0, sign * 0.14] },
      { joint: `shin${side}`, color: C.robeShade, size: [0.173, 0.31, 0.26], at: [sign * 0.136, -0.14, 0], rotate: [0, 0, sign * 0.14] },
      { joint: `shin${side}`, color: C.lining, size: [0.19, 0.12, 0.264], at: [sign * 0.158, -0.34, 0], rotate: [0, 0, sign * 0.14] },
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
