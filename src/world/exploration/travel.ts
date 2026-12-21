import { Vector3 } from 'three';
import { createHit, type PhysicsWorld } from '../../physics/PhysicsWorld';
import type { AnchorRegistry } from '../AnchorRegistry';
import { Layer } from '../../physics/collisionGroups';
import { bank, EAST, WEST, inside, key, neighborhood, SIZE, tileAt, type Tile } from './grid';
import type { Destination } from './destination';
import { mountTile, terrainMaterial } from './mountTile';
import type { createStream } from './stream';

export { RIDGE } from './grid';
export const GATE = { x: 2, z: 0 };

/** Hold the old view during travel. Mount and refresh before the first tick at the destination. */
export class Travel {
  private readonly mounted = new Map<string, ReturnType<typeof mountTile>>();
  readonly material = terrainMaterial();
  private destination: Tile | null = null;
  private focus = '';
  private wanted: Tile[] = [];
  private arrived = false;
  blocked: Tile | null = null;
  activationMs = 0;

  constructor(
    readonly stream: ReturnType<typeof createStream>,
    private physics: PhysicsWorld,
    private anchors?: AnchorRegistry,
    private contains: Destination['contains'] = () => false,
  ) {}

  get active() {
    return this.mounted.size;
  }
  get pending() {
    return !!this.destination;
  }
  get failed() {
    const needed = this.destination ?? this.blocked;
    return !!needed && this.stream.read(needed) === 'failed';
  }
  get canCancel() {
    return this.arrived && this.pending;
  }
  canEnter(tile: Tile) {
    return this.mounted.has(key(tile));
  }

  requestTravel(target: Tile) {
    if (!inside(target)) return;
    this.destination = target;
    this.blocked = null;
    this.stream.focus(target);
  }
  cancel() {
    if (this.canCancel) {
      this.destination = null;
      this.focus = '';
    }
  }
  retry() {
    for (const tile of this.wanted) this.stream.retry(tile);
  }

  canCross(from: Vector3, to: Vector3, radius: number) {
    // Destination colliders take over beyond the valley floor.
    if (to.x >= EAST) return this.canEnter(GATE) && this.contains(to.x, to.z);
    // The plane colliders handle ordinary contact. Also reject positions beyond
    // the strip after a teleport or a move above the visible crest.
    if (to.x < WEST || to.z < bank(to.x, -1) || to.z > bank(to.x, 1)) return false;
    // Keep Retry tappable when the player stops pushing against a failed boundary.
    if (this.blocked && this.canEnter(this.blocked)) this.blocked = null;
    const min = tileAt(Math.min(from.x, to.x) - radius, Math.min(from.z, to.z) - radius);
    const max = tileAt(Math.max(from.x, to.x) + radius, Math.max(from.z, to.z) + radius);
    for (let x = min.x; x <= max.x; x++)
      for (let z = min.z; z <= max.z; z++) {
        if (!this.canEnter({ x, z })) {
          this.blocked = { x, z };
          return false;
        }
      }
    if (this.blocked) {
      const { x, z } = this.blocked;
      const gap = Math.max(x * SIZE - to.x, to.x - (x + 1) * SIZE, z * SIZE - to.z, to.z - (z + 1) * SIZE);
      if (gap > radius + 0.5) this.blocked = null;
    }
    return true;
  }

  update(player: Vector3): Vector3 | null {
    const center = this.destination ?? (player.x >= EAST ? GATE : tileAt(player.x, player.z));
    const id = key(center);
    if (id !== this.focus) {
      this.focus = id;
      this.stream.focus(center);
      this.wanted = [center, ...neighborhood(center, 1).filter((t) => key(t) !== id)];
    }
    this.activationMs = 0;
    let changed = false;
    for (const tile of this.wanted) {
      if (this.canEnter(tile)) continue;
      const data = this.stream.read(tile);
      if (typeof data === 'string') {
        if (this.pending && key(tile) === id) return null;
        continue;
      }
      const start = performance.now();
      this.mounted.set(key(tile), mountTile(data, this.physics, this.anchors));
      this.activationMs = performance.now() - start;
      changed = true;
      break;
    }
    if (changed) this.physics.refreshQueries();
    let arrival: Vector3 | null = null;
    if (this.destination) {
      const hit = createHit();
      const x = id === key(GATE) ? 450 : (center.x + 0.5) * SIZE;
      const origin = new Vector3(x, 250, (center.z + 0.5) * SIZE);
      if (!this.physics.raycast(origin, new Vector3(0, -1, 0), 400, Layer.WORLD, hit)) {
        this.mounted.get(id)?.dispose();
        this.mounted.delete(id);
        this.stream.invalidate(center);
        this.physics.refreshQueries();
        return null;
      }
      arrival = origin;
      arrival.y += 0.06 - hit.distance;
      this.destination = null;
      this.arrived = true;
    }
    let removed = false;
    for (const [name, tile] of this.mounted) {
      if (this.wanted.some((t) => key(t) === name)) continue;
      tile.dispose();
      this.mounted.delete(name);
      removed = true;
    }
    if (removed) this.physics.refreshQueries();
    return arrival;
  }

  dispose() {
    this.stream.dispose();
    for (const tile of this.mounted.values()) tile.dispose();
    this.mounted.clear();
    this.material.dispose();
  }
}
