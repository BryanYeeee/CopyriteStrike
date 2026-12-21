import { expect, it } from 'vitest';
import { bank, EAST, EDGE_ROW, floorHeight, key, road, section, WEST, neighborhood, tileAt } from './grid';
import type { TileData } from './route';

it('uses signed grid cells and clips both rings at the limits', () => {
  expect(tileAt(-0.01, 200)).toEqual({ x: -1, z: 1 });
  for (const [x, z, inner, outer] of [
    [0, 0, 3, 5],
    [-2, 0, 2, 3],
    [2, 0, 2, 3],
  ]) {
    expect(new Set(neighborhood({ x, z }, 1).map(key)).size).toBe(inner);
    expect(new Set(neighborhood({ x, z }, 2).map(key)).size).toBe(outer);
  }
});

it('bakes matching shared edges and valid triangles on all five tiles', () => {
  const tiles = Object.values(
    import.meta.glob<TileData>('../../../public/world/approach/*.json', { eager: true, import: 'default' }),
  );
  expect(new Set(tiles.map((t) => key(t.tile))).size).toBe(5);
  const heights = new Map<string, number>();
  let overlaps = 0;
  for (const { positions, indices } of tiles) {
    expect(Math.min(...indices)).toBe(0);
    expect(Math.max(...indices)).toBe(positions.length / 3 - 1);
    for (let i = 0; i < positions.length; i += 3) {
      const id = positions[i] + ',' + positions[i + 2];
      if (heights.has(id)) {
        expect(positions[i + 1]).toBe(heights.get(id));
        overlaps++;
      }
      expect(positions[i + 1]).toBeCloseTo(floorHeight(positions[i], positions[i + 2]), 2);
      heights.set(id, positions[i + 1]);
    }
  }
  expect(overlaps).toBe(4 * (2 * EDGE_ROW + 1));
});

it('keeps a narrow lane with room for a fighter on each side until the gate', () => {
  for (let x = WEST; x <= EAST; x += 2.5) {
    expect(section(x, 2) - section(x, -2)).toBeCloseTo(3.5);
    for (const side of [-1, 1]) {
      expect(section(x, EDGE_ROW * side)).toBeCloseTo(bank(x, side));
      expect(Math.abs(bank(x, side) - road(x))).toBeGreaterThan(3.8);
      if (x <= 425) expect(Math.abs(bank(x, side) - road(x))).toBeLessThan(6.2);
      const rise = floorHeight(x, section(x, 3 * side)) - floorHeight(x, road(x));
      expect(Math.abs(rise)).toBeLessThan(0.1);
    }
  }
});
