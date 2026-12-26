// Run with Node 22.18+. The valley has one row of tiles and no land beyond its walls.
import { mkdirSync, writeFileSync } from 'node:fs';
import { EAST, SIZE, floorStrip, key, neighborhood } from '../src/world/exploration/grid.ts';

const out = new URL('../public/world/approach/', import.meta.url);
mkdirSync(out, { recursive: true });
const round = (v) => Math.round(v * 1000) / 1000;
for (const tile of neighborhood({ x: 0, z: 0 }, 2)) {
  const start = tile.x * SIZE;
  const { positions, indices } = floorStrip(start, Math.min(EAST, start + SIZE));
  writeFileSync(
    new URL(key(tile) + '.json', out),
    JSON.stringify({ tile, positions: positions.map(round), indices }) + '\n',
  );
}
