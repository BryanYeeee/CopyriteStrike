import type { Vector3 } from 'three';
import { columns, GATE, RX, RZ, ARC, TOWER, TUNNEL, WIDTH } from '../../world/colosseum/layout';

export const BASE_RADIUS = 0.34;
// Obstacles use metre cells. Each horde size uses one scaled metre per cell.
export const STRIDE = 512;
export function cell(x: number, z: number, size = 1): number {
  return (Math.floor(z / size) + 256) * STRIDE + Math.floor(x / size) + 256;
}

const edgeX = RX * Math.cos(ARC / 2) - 0.45;
const edgeZ = GATE - 0.45;
const doorWidth = WIDTH - 0.6;
const blocks = columns.map(({ x, z, r }) => ({ x, z, half: r * 1.4 + 0.4 }));
blocks.push({ x: TOWER.x, z: TOWER.z, half: TOWER.r + BASE_RADIUS });
const nearby = new Uint8Array(STRIDE * STRIDE);
blocks.forEach(({ x, z, half }, i) => {
  const span = Math.ceil(half + 9);
  for (let dx = -span; dx <= span; dx++) {
    for (let dz = -span; dz <= span; dz++) {
      const key = cell(x + dx, z + dz);
      // The tower and nearest column share steering cells. Keep the closer edge.
      const other = blocks[nearby[key] - 1];
      if (other && Math.max(Math.abs(x + dx - other.x), Math.abs(z + dz - other.z)) - other.half
        <= Math.max(Math.abs(dx), Math.abs(dz)) - half) continue;
      nearby[key] = i + 1;
    }
  }
});

export function clearSpawn(x: number, z: number, pad = 0): boolean {
  if ((x / (RX - 3 - pad)) ** 2 + (z / (RZ - 3 - pad)) ** 2 > 1) return false;
  // Giant footprints can extend beyond the nine metres covered by the lookup grid.
  if (pad > 8) return blocks.every(b => Math.max(Math.abs(x - b.x), Math.abs(z - b.z)) > b.half + 0.1 + pad);
  const b = blocks[nearby[cell(x, z)] - 1];
  return !b || Math.max(Math.abs(x - b.x), Math.abs(z - b.z)) > b.half + 0.1 + pad;
}

/** Ground-level crowd collision without a character controller per enemy. */
export function confine(p: Vector3, previous: Vector3, pad = 0): void {
  const door = doorWidth - pad;
  if (Math.abs(p.z) > edgeZ - pad && (Math.abs(p.x) < door || Math.abs(previous.z) > edgeZ - pad)) {
    p.x = Math.max(-door, Math.min(door, p.x));
    p.z = Math.sign(p.z) * Math.min(GATE + TUNNEL - 1.5 - pad, Math.abs(p.z));
    return;
  }
  const scale = (p.x / (edgeX - pad)) ** 2 + (p.z / (edgeZ - pad)) ** 2;
  if (scale > 1) {
    const k = 1 / Math.sqrt(scale);
    p.x *= k;
    p.z *= k;
  }
  const b = blocks[nearby[cell(p.x, p.z)] - 1];
  if (!b) return;
  const dx = p.x - b.x, dz = p.z - b.z;
  const half = b.half + pad;
  if (Math.abs(dx) >= half || Math.abs(dz) >= half) return;
  if (Math.abs(dx) > Math.abs(dz)) p.x = b.x + Math.sign(dx || 1) * half;
  else p.z = b.z + Math.sign(dz || 1) * half;
}

/** Aim through the gate first, then slide around the near corner of a plinth. */
export function approach(p: Vector3, target: Vector3, out: Vector3, pad = 0): void {
  const door = doorWidth - pad;
  let x = target.x, z = target.z;
  const inside = Math.abs(p.z) > GATE - 1;
  if (inside && (Math.abs(x) > door || Math.sign(p.z) !== Math.sign(z))) {
    x = Math.max(-door + 1, Math.min(door - 1, p.x));
    z = Math.sign(p.z) * (GATE - 6);
  } else if (!inside && Math.abs(z) > GATE && Math.abs(p.x) >= door - 1) {
    x = Math.sign(p.x) * (door - 2);
    z = Math.sign(z) * (GATE - 3);
  }
  out.set(x - p.x, 0, z - p.z).normalize();
  const b = blocks[nearby[cell(p.x, p.z)] - 1];
  if (!b) return;
  const dx = b.x - p.x, dz = b.z - p.z;
  const along = dx * out.x + dz * out.z;
  const offset = dx * out.z - dz * out.x;
  const margin = (b.half + pad) * Math.SQRT2 + 0.5;
  if (along <= 0 || Math.abs(offset) >= margin || along > Math.hypot(x - p.x, z - p.z)) return;
  const turn = (offset > 0 ? -1 : 1) * (margin - Math.abs(offset)) / Math.max(0.4, along - margin);
  out.set(out.x + turn * out.z, 0, out.z - turn * out.x).normalize();
}
