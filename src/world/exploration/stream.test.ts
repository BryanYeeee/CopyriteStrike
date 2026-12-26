import { expect, it } from 'vitest';
import { key, type Tile } from './grid';
import { createStream } from './stream';
import type { TileData } from './route';

const origin = { x: -2, z: 0 };
const far = { x: 2, z: 0 };
const data = (tile: Tile): TileData => ({ tile, positions: [], indices: [] });
const settle = () => new Promise((resolve) => setTimeout(resolve, 0));

it('caps concurrency, prioritizes the center and rejects late completions', async () => {
  let resolveOld!: (data: TileData) => void;
  const old = new Promise<TileData>((resolve) => {
    resolveOld = resolve;
  });
  const requests: Tile[] = [];
  let active = 0,
    peak = 0;
  const stream = createStream(async (tile) => {
    requests.push(tile);
    peak = Math.max(++active, peak);
    try {
      return await (requests.length === 1 ? old : data(tile));
    } finally {
      active--;
    }
  });
  stream.focus(origin);
  expect(requests[0]).toEqual(origin);
  stream.focus(far);
  stream.focus(origin);
  await settle();
  const fresh = stream.read(origin);
  expect(fresh).toEqual(data(origin));
  resolveOld(data(origin));
  await settle();
  expect(stream.read(origin)).toBe(fresh);
  expect(peak).toBeLessThanOrEqual(4);
});

it('promotes cached tiles and requires explicit retry after an error', async () => {
  const calls: string[] = [];
  const stream = createStream(async (tile) => {
    calls.push(key(tile));
    if (calls.length === 1) throw Error('offline');
    return data(tile);
  });
  stream.focus(origin);
  await settle();
  stream.focus({ x: 0, z: 0 });
  await settle();
  expect(stream.read(origin)).toBe('failed');
  expect(calls.filter((id) => id === '2_0')).toHaveLength(1);
  stream.retry(origin);
  await settle();
  expect(stream.read(origin)).toEqual(data(origin));
  for (let i = 0; i < 20; i++) {
    for (const target of [far, origin]) {
      stream.focus(target);
      await settle();
      expect(stream.retained).toBeLessThanOrEqual(5);
      expect(stream.inFlight).toBe(0);
    }
  }
  stream.dispose();
  expect(stream.retained).toBe(0);
});
