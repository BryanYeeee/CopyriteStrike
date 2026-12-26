import type { PhysicsWorld } from '../physics/PhysicsWorld';
import type { Travel } from '../world/exploration/travel';
import { fetchTile } from '../world/exploration/route';
import type { Tile } from '../world/exploration/grid';

export function summarizeFrames(samplesMs: number[]) {
  const sorted = [...samplesMs].sort((a, b) => a - b);
  return { p95: sorted[Math.ceil(sorted.length * 0.95) - 1] ?? 0, max: sorted.at(-1) ?? 0 };
}

export class StreamingStats {
  readout = '';
  private frames: number[] = [];
  private activation = 0;
  private bytes = 0;
  private fetchMs = 0;

  load = async (tile: Tile, signal: AbortSignal) => {
    const start = performance.now();
    const data = await fetchTile(tile, signal, bytes => (this.bytes += bytes));
    this.fetchMs = performance.now() - start;
    return data;
  };

  sample(travel: Travel, physics: PhysicsWorld, frameDt: number) {
    if (frameDt > 0) this.frames.push(frameDt * 1000);
    this.activation = Math.max(this.activation, travel.activationMs);
    if (this.frames.length % 10 !== 0) return;
    const { p95, max } = summarizeFrames(this.frames);
    this.readout = [
      `p95 ${p95.toFixed(1)} ms · max ${max.toFixed(1)} ms`,
      `${travel.active} active · ${travel.stream.retained} retained · ${travel.stream.inFlight} requests`,
      `${Math.round(this.bytes / 1024)} KiB · fetch ${this.fetchMs.toFixed(1)} ms · mount ${this.activation.toFixed(1)} ms`,
      `${physics.raw.colliders.len()} colliders`,
    ].join('\n');
    if (this.frames.length >= 300) {
      this.frames = [];
      this.activation = 0;
    }
  }
}
