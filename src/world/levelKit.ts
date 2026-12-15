// Pure helpers for writing level data.
import type { Batch, Solid, Vec3 } from './levelTypes';

type Range = readonly [number, number];

/** A solid from its extents. */
export function block(batch: Batch, color: number, x: Range, y: Range, z: Range): Solid {
  return {
    batch,
    color,
    center: [(x[0] + x[1]) / 2, (y[0] + y[1]) / 2, (z[0] + z[1]) / 2],
    size: [x[1] - x[0], y[1] - y[0], z[1] - z[0]],
  };
}

export interface Tier {
  y: Range;
  inset: number;
}

/** Offset so line-of-sight rays don't hit the anchor's own building. */
const ANCHOR_OFFSET = 0.3;
const EDGE_ANCHOR_START = 18;
const EDGE_ANCHOR_SPACING = 12;

/** Roof corners and edge midpoints, plus rows up the four vertical corner edges. */
export function tierAnchors(x: Range, z: Range, tier: Tier): Vec3[] {
  const xs = [x[0] + tier.inset - ANCHOR_OFFSET, x[1] - tier.inset + ANCHOR_OFFSET] as const;
  const zs = [z[0] + tier.inset - ANCHOR_OFFSET, z[1] - tier.inset + ANCHOR_OFFSET] as const;
  const [bottom, top] = tier.y;
  const roof = top + ANCHOR_OFFSET;
  const midX = (x[0] + x[1]) / 2;
  const midZ = (z[0] + z[1]) / 2;

  const anchors: Vec3[] = [];
  for (const cx of xs) for (const cz of zs) anchors.push([cx, roof, cz]);
  for (const cx of xs) anchors.push([cx, roof, midZ]);
  for (const cz of zs) anchors.push([midX, roof, cz]);

  for (let h = EDGE_ANCHOR_START; h < top; h += EDGE_ANCHOR_SPACING) {
    if (h <= bottom) continue;
    for (const cx of xs) for (const cz of zs) anchors.push([cx, h, cz]);
  }
  return anchors;
}

export function tierSolid(x: Range, z: Range, tier: Tier, color: number): Solid {
  return block(
    'buildings', color,
    [x[0] + tier.inset, x[1] - tier.inset], tier.y, [z[0] + tier.inset, z[1] - tier.inset],
  );
}

/** Seeded PRNG, so the backdrop is the same on every load. */
export function mulberry32(seed: number): () => number {
  let a = seed >>> 0;
  return () => {
    a = (a + 0x6d2b79f5) >>> 0;
    let t = Math.imul(a ^ (a >>> 15), a | 1);
    t ^= t + Math.imul(t ^ (t >>> 7), t | 61);
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}
