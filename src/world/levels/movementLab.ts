// Test equipment east of spawn (x 110…170): ramps, a low tunnel, steps and a wall.
import { PALETTE } from '../../render/atmosphere';
import { block } from '../levelKit';
import type { Decal, Solid } from '../levelTypes';

const RAD = Math.PI / 180;
const SLAB = 0.4;

/** A ramp rising toward +X whose top surface starts at ground level at `x`. */
function ramp(x: number, z: number, run: number, width: number, angle: number): Solid {
  const length = run / Math.cos(angle * RAD);
  const rise = run * Math.tan(angle * RAD);
  return {
    batch: 'lab',
    color: PALETTE.labAccent,
    // Centre of the top surface, moved half the thickness along the inward normal.
    center: [
      x + run / 2 + (Math.sin(angle * RAD) * SLAB) / 2,
      rise / 2 - (Math.cos(angle * RAD) * SLAB) / 2,
      z,
    ],
    size: [length, SLAB, width],
    rotation: [0, 0, angle],
  };
}

/** Clearance under the tunnel roof (m). */
export const TUNNEL_CLEARANCE = 1.2;
export const TUNNEL = { x: [122, 134], z: [4, 8] } as const;
export const STEP_HEIGHTS = [0.3, 0.6, 1.2, 2.5, 4];

export function movementLab(): { solids: Solid[]; decals: Decal[] } {
  const { x, z } = TUNNEL;
  const solids: Solid[] = [
    ramp(116, -19, 12, 6, 15),
    ramp(116, -9, 12, 6, 30),
    // Too steep to walk up.
    ramp(148, -19, 4, 6, 60),
    block('lab', PALETTE.lab, x, [0, TUNNEL_CLEARANCE], [z[0] - 0.3, z[0]]),
    block('lab', PALETTE.lab, x, [0, TUNNEL_CLEARANCE], [z[1], z[1] + 0.3]),
    block('lab', PALETTE.labAccent, x, [TUNNEL_CLEARANCE, 1.7], [z[0] - 0.3, z[1] + 0.3]),
    // 20 × 6 m wall for scraping.
    block('lab', PALETTE.lab, [140, 160], [0, 6], [22, 23]),
  ];
  STEP_HEIGHTS.forEach((height, i) => {
    const left = 120 + i * 6;
    solids.push(block('lab', PALETTE.concrete, [left, left + 3], [0, height], [15, 18]));
  });

  // Distance strip: a line every metre, bold every five.
  const decals: Decal[] = [];
  for (let i = 0; i <= 50; i++) {
    const half = i % 5 === 0 ? 0.08 : 0.025;
    decals.push({ x: [110 + i - half, 110 + i + half], z: [-2, 2], color: PALETTE.markingWhite, layer: 2 });
  }
  return { solids, decals };
}
