import { afterEach, expect, it, vi } from 'vitest';
import { fetchTile } from './route';

afterEach(() => vi.unstubAllGlobals());
it.each([
  { positions: [0, null, 0, 1, 0, 0, 0, 0, 1] },
  { indices: [0, 1, 1] },
  { positions: [500, 0, 0, 501, 0, 0, 500, 0, 1] },
])('rejects invalid terrain before it reaches Rapier (%j)', async (invalid) => {
  const tile = { x: 0, z: 0 };
  const json = JSON.stringify({
    tile,
    positions: [0, 0, 0, 1, 0, 0, 0, 0, 1],
    indices: [0, 2, 1],
    ...invalid,
  });
  vi.stubGlobal('fetch', async () => new Response(json));
  await expect(fetchTile(tile, new AbortController().signal)).rejects.toThrow();
});

it('accepts every baked tile', async () => {
  const tiles = Object.values(
    import.meta.glob<import('./route').TileData>('../../../public/world/approach/*.json', {
      eager: true,
      import: 'default',
    }),
  );
  for (const data of tiles) {
    vi.stubGlobal('fetch', async () => new Response(JSON.stringify(data)));
    expect((await fetchTile(data.tile, new AbortController().signal)).tile).toEqual(data.tile);
  }
});
