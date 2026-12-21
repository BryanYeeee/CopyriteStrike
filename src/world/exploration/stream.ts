import { key, neighborhood, type Tile } from './grid';
import type { TileData } from './route';

type Result = TileData | 'pending' | 'failed';
interface Entry {
  tile: Tile;
  result: Result;
  request?: AbortController;
}

export function createStream(load: (tile: Tile, signal: AbortSignal) => Promise<TileData>) {
  const entries = new Map<string, Entry>();
  let queue: Entry[] = [];
  let last: Tile | undefined;
  let inFlight = 0;

  async function start(entry: Entry) {
    const request = (entry.request = new AbortController());
    inFlight++;
    try {
      // Eviction removes the entire entry, so a late result can't replace a newer one.
      entry.result = await load(entry.tile, request.signal);
    } catch {
      entry.result = 'failed';
    } finally {
      entry.request = undefined;
      inFlight--;
      pump();
    }
  }

  function pump() {
    while (queue.length && inFlight < 4) void start(queue.shift()!);
  }

  function focus(center: Tile) {
    if (last && key(last) === key(center)) return;
    const dx = Math.sign(center.x - (last?.x ?? center.x));
    const dz = Math.sign(center.z - (last?.z ?? center.z));
    last = center;
    function priority(tile: Tile) {
      const x = tile.x - center.x,
        z = tile.z - center.z;
      return 10 * Math.max(Math.abs(x), Math.abs(z)) - dx * x - dz * z;
    }
    const desired = neighborhood(center, 2).sort((a, b) => priority(a) - priority(b));
    const keep = new Set(desired.map(key));
    for (const [id, entry] of entries) {
      if (!keep.has(id)) {
        entries.delete(id);
        entry.request?.abort();
      }
    }
    queue = [];
    for (const tile of desired) {
      const entry: Entry = entries.get(key(tile)) ?? { tile, result: 'pending' };
      entries.set(key(tile), entry);
      if (entry.result === 'pending' && !entry.request) queue.push(entry);
    }
    pump();
  }

  return {
    focus,
    get retained() {
      return entries.size;
    },
    get inFlight() {
      return inFlight;
    },
    read(tile: Tile): Result {
      return entries.get(key(tile))?.result ?? 'pending';
    },
    invalidate(tile: Tile) {
      const entry = entries.get(key(tile));
      if (entry && typeof entry.result !== 'string') entry.result = 'failed';
    },
    retry(tile: Tile) {
      const entry = entries.get(key(tile));
      if (entry?.result !== 'failed') return;
      entry.result = 'pending';
      queue.unshift(entry);
      pump();
    },
    dispose() {
      queue = [];
      for (const entry of entries.values()) entry.request?.abort();
      entries.clear();
      last = undefined;
    },
  };
}
