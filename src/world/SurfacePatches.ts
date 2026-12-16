// A pooled store of patches on surfaces: puddles, water, anything round that lives a while
// (docs/characters/george-pig.md §13). Sim only, kind-agnostic, no fighter imports.
import { Vector3 } from 'three';

export interface PatchKind {
  readonly id: string;
  /** Live tuning, through a getter. */
  readonly radius: number;
  /** Seconds; live tuning. */
  readonly lifetime: number;
  /** Per owner; past it, that owner's oldest patch of the kind is recycled. */
  readonly max: number;
}

export interface Patch {
  alive: boolean;
  kind: PatchKind;
  ownerId: string;
  /** Unique per spawn: a slot is reused, so check it before trusting a held patch. */
  serial: number;
  age: number;
  /** Captured at spawn. */
  scale: number;
  spent: boolean;
  /** Normal.y ≥ cos 50° at spawn. Wall and ceiling patches are decorative. */
  floor: boolean;
  /** Free for the owner. */
  tag: number;
  readonly position: Vector3;
  readonly normal: Vector3;
}

export const PATCH_POOL = 64;
const FLOOR_NORMAL_Y = Math.cos((50 * Math.PI) / 180);

export class SurfacePatches {
  readonly all: readonly Patch[];
  private serial = 0;

  constructor() {
    this.all = Array.from({ length: PATCH_POOL }, () => ({
      alive: false, kind: null as unknown as PatchKind, ownerId: '', serial: 0, age: 0,
      scale: 1, spent: false, floor: false, tag: 0,
      position: new Vector3(), normal: new Vector3(0, 1, 0),
    }));
  }

  /** A new patch. The owner's oldest of the kind is recycled at the kind's max, and the oldest of all if the pool is full. */
  spawn(
    kind: PatchKind, point: Vector3, normal: Vector3, ownerId: string, scale = 1, tag = 0,
  ): Patch {
    let slot: Patch | null = null;
    let mine = 0;
    let oldestMine: Patch | null = null;
    let oldest: Patch | null = null;
    for (const p of this.all) {
      if (!p.alive) {
        slot ??= p;
        continue;
      }
      if (!oldest || p.age > oldest.age) oldest = p;
      if (p.ownerId === ownerId && p.kind.id === kind.id) {
        mine++;
        if (!oldestMine || p.age > oldestMine.age) oldestMine = p;
      }
    }
    if (mine >= kind.max && oldestMine) slot = oldestMine;
    else slot ??= oldest!;

    slot.alive = true;
    slot.kind = kind;
    slot.ownerId = ownerId;
    slot.serial = ++this.serial;
    slot.age = 0;
    slot.scale = scale;
    slot.spent = false;
    slot.tag = tag;
    slot.position.copy(point);
    slot.normal.copy(normal);
    slot.floor = normal.y >= FLOOR_NORMAL_Y;
    return slot;
  }

  /** Ages every patch; one past its lifetime, or spent, is gone. */
  tick(dt: number): void {
    for (const p of this.all) {
      if (!p.alive) continue;
      p.age += dt;
      if (p.spent || p.age >= p.kind.lifetime) p.alive = false;
    }
  }

  radiusOf(p: Patch): number {
    return p.kind.radius * p.scale;
  }

  /** The nearest live, unspent floor patch of a kind and owner that contains the point. */
  nearestFloor(
    point: Vector3, kindId: string, ownerId: string, slack: number, maxRise: number,
  ): Patch | null {
    let best: Patch | null = null;
    let bestD = Infinity;
    for (const p of this.all) {
      if (!p.alive || p.spent || !p.floor || p.kind.id !== kindId || p.ownerId !== ownerId) continue;
      if (Math.abs(point.y - p.position.y) > maxRise) continue;
      const d = Math.hypot(point.x - p.position.x, point.z - p.position.z);
      if (d > this.radiusOf(p) + slack || d >= bestD) continue;
      best = p;
      bestD = d;
    }
    return best;
  }

  /** Removes one owner's patches, or everyone's. */
  clear(ownerId?: string): void {
    for (const p of this.all) {
      if (ownerId === undefined || p.ownerId === ownerId) p.alive = false;
    }
  }
}
