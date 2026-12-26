import { key, SIZE, type Tile } from './grid';

export interface TileData {
  tile: Tile;
  positions: number[];
  indices: number[];
}

export async function fetchTile(
  tile: Tile,
  signal: AbortSignal,
  recordBytes?: (n: number) => void,
): Promise<TileData> {
  const response = await fetch(import.meta.env.BASE_URL + 'world/approach/' + key(tile) + '.json', {
    signal,
  });
  if (!response.ok) throw new Error('Terrain request failed ' + response.status);
  const bytes = await response.arrayBuffer();
  recordBytes?.(bytes.byteLength);
  const data: TileData = JSON.parse(new TextDecoder().decode(bytes));
  const { positions, indices } = data;
  const within = (v: number, cell: number) => v >= cell * SIZE && v <= (cell + 1) * SIZE;
  if (
    key(data.tile) !== key(tile) ||
    !positions.length ||
    positions.length % 3 ||
    !indices.length ||
    indices.length % 3 ||
    !positions.every(Number.isFinite)
  ) {
    throw new Error('Invalid terrain data');
  }
  for (let i = 0; i < positions.length; i += 3) {
    if (!within(positions[i], tile.x) || !within(positions[i + 2], tile.z))
      throw new Error('Off-grid vertex');
  }
  for (let i = 0; i < indices.length; i += 3) {
    const a = indices[i] * 3,
      b = indices[i + 1] * 3,
      c = indices[i + 2] * 3;
    const area =
      (positions[b + 2] - positions[a + 2]) * (positions[c] - positions[a]) -
      (positions[b] - positions[a]) * (positions[c + 2] - positions[a + 2]);
    if (
      !(area > 0) ||
      !Number.isInteger(indices[i]) ||
      !Number.isInteger(indices[i + 1]) ||
      !Number.isInteger(indices[i + 2])
    )
      throw new Error('Invalid terrain triangle');
  }
  return data;
}
