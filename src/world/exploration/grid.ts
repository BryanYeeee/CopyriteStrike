export interface Tile {
  x: number;
  z: number;
}
export const SIZE = 200;
export const RIDGE = { x: -2, z: 0 };
export const RIDGE_X = (RIDGE.x + 0.5) * SIZE;
export const key = ({ x, z }: Tile) => x + '_' + z;
export const tileAt = (x: number, z: number): Tile => ({ x: Math.floor(x / SIZE), z: Math.floor(z / SIZE) });
export const inside = ({ x, z }: Tile) => x >= -2 && x <= 2 && z === 0;

export function neighborhood(center: Tile, radius: number): Tile[] {
  const tiles: Tile[] = [];
  for (let x = center.x - radius; x <= center.x + radius; x++) {
    for (let z = center.z - radius; z <= center.z + radius; z++) {
      if (inside({ x, z })) tiles.push({ x, z });
    }
  }
  return tiles;
}

// Shared by the terrain bake, wall planes and mist height field.
export const WEST = -400;
export const EAST = 530;
export const clamp = (v: number) => Math.max(0, Math.min(1, v));
export function road(x: number) {
  const u = x - RIDGE_X;
  return 100 + clamp((250 - x) / 130) * (2.4 * Math.sin(u / 31) + 1.15 * Math.sin(u / 14));
}

export function bank(x: number, side: number) {
  const forecourt = clamp((x - 425) / 70);
  const width =
    5 +
    0.55 * Math.sin(x / 17 + side) +
    0.36 * Math.cos(x / 8 - side) +
    0.23 * Math.sin(x / 3.7) +
    13 * forecourt * forecourt * (3 - 2 * forecourt);
  return road(x) + side * width;
}

export const ROAD_HALF_WIDTH = 1.75;

export function floorHeight(x: number, z: number) {
  const d = Math.abs(z - road(x));
  const ridge = 67 * Math.exp(-(((x - RIDGE_X + 30) / 178) ** 2));
  const shoulders = clamp((d - 2.5) / 4) * clamp((425 - x) / 30);
  const slope =
    shoulders * shoulders * (0.48 + 0.13 * Math.sin(x / 7 + z / 4) + 0.1 * Math.cos(z / 3 - x / 5));
  const river =
    -4.5 * clamp((32 - Math.abs(x - 300)) / 18) * clamp((d - ROAD_HALF_WIDTH) / (2.5 - ROAD_HALF_WIDTH));
  return river + (ridge + 2 * Math.sin(x / 43)) * clamp((260 - x) / 80) + slope;
}

export const EDGE_ROW = 6;
export const STEP = 2.5;

export function section(x: number, row: number) {
  const center = road(x);
  const side = Math.sign(row);
  const i = Math.abs(row);
  if (i <= 2) return center + (ROAD_HALF_WIDTH * row) / 2;
  const verge = center + side * 2.5;
  return verge + (bank(x, side) - verge) * ((i - 3) / (EDGE_ROW - 3));
}

// Use identical triangles for streamed collision and the visible road.
export function floorStrip(start: number, end: number) {
  const positions: number[] = [],
    indices: number[] = [];
  const stride = 2 * EDGE_ROW + 1;
  for (let x = start; x <= end; x += STEP) {
    for (let row = -EDGE_ROW; row <= EDGE_ROW; row++) {
      const z = section(x, row);
      const a = positions.length / 3;
      const b = a + stride;
      positions.push(x, floorHeight(x, z), z);
      if (x < end && row < EDGE_ROW) indices.push(a, a + 1, b, b, a + 1, b + 1);
    }
  }
  return { positions, indices };
}
