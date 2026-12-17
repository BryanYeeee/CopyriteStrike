// Her walls as sim: four slots, each a solid box that rises, stands, flies, is carried and breaks.
import { Quaternion, Vector3 } from 'three';
import type { CombatWorld } from '../../../combat/CombatWorld';
import type { CoverHit } from '../../../combat/types';
import type { PhysicsWorld } from '../../../physics/PhysicsWorld';
import { TemporaryBox } from '../../../physics/TemporaryBox';
import type { EarthTuning } from './tuning';

const SLOTS = 10;
/** An old wall goes back into the ground over this (s). */
const SINK_TIME = 0.25;
const UP = new Vector3(0, 1, 0);
const probe = new Vector3();

export type WallPhase =
  'free' | 'rising' | 'standing' | 'sinking' | 'lifting' | 'flying' | 'pulling' | 'carried' | 'thrown';

export interface Wall {
  phase: WallPhase;
  readonly box: TemporaryBox;
  /** The centre of the slab. */
  readonly position: Vector3;
  readonly rotation: Quaternion;
  /** The way she faced when she raised it: the way it launches. */
  readonly facing: Vector3;
  readonly velocity: Vector3;
  /** Height of the floor it rose from. */
  ground: number;
  /** How many walls high it is. */
  stories: number;
  /** Height of its top above the floor as this rise began. */
  from: number;
  health: number;
  age: number;
  serial: number;
  off: (() => void) | null;
}

export class Walls {
  readonly all: Wall[];
  readonly size = new Vector3();
  private serial = 0;
  /** A fire shot, or the like, struck a wall. */
  onBurn: (wall: Wall, dir: Vector3) => void = () => {};
  /** It broke apart. */
  onCrumble: (wall: Wall) => void = () => {};

  constructor(
    physics: PhysicsWorld, private readonly combat: CombatWorld, readonly tuning: EarthTuning,
    private readonly burns: (kind: string) => boolean,
  ) {
    this.all = Array.from({ length: SLOTS }, () => ({
      phase: 'free' as WallPhase, box: new TemporaryBox(physics), position: new Vector3(),
      rotation: new Quaternion(), facing: new Vector3(0, 0, -1), velocity: new Vector3(),
      ground: 0, stories: 1, from: 0, health: 0, age: 0, serial: 0, off: null,
    }));
  }

  height(wall: Wall): number {
    return this.tuning.wallHeight * wall.stories;
  }

  /** One wall taller, rising from where its top is now. False if it can't. */
  grow(wall: Wall): boolean {
    const t = this.tuning;
    if (wall.phase !== 'standing' || wall.stories >= t.wallStories) return false;
    const top = this.height(wall);
    this.size.set(t.wallWidth, t.wallHeight, t.wallThickness);
    probe.copy(wall.position).y = wall.ground + top + t.wallHeight / 2 + 0.05;
    if (!wall.box.fits(probe, this.size, wall.rotation, true)) return false;
    wall.stories++;
    wall.from = top;
    wall.health = t.wallHealth;
    this.enter(wall, 'rising');
    wall.position.y = wall.ground + top - this.height(wall) / 2;
    this.solidify(wall);
    return true;
  }

  /** Walls that count against the limit. */
  get count(): number {
    let n = 0;
    for (const w of this.all) if (w.phase !== 'free' && w.phase !== 'sinking') n++;
    return n;
  }

  /** A new wall on the floor at `base`, across `facing`; null if there is no room. */
  raise(base: Vector3, facing: Vector3): Wall | null {
    const t = this.tuning;
    const wall = this.all.find((w) => w.phase === 'free');
    if (!wall) return null;
    this.size.set(t.wallWidth, t.wallHeight, t.wallThickness);
    wall.rotation.setFromAxisAngle(UP, Math.atan2(-facing.x, -facing.z));
    wall.position.copy(base).y += t.wallHeight / 2 + 0.08;
    if (!wall.box.fits(wall.position, this.size, wall.rotation, true)) return null;
    // The one in her hands is never the one to go.
    for (let spare = SLOTS; spare > 0 && this.count >= t.wallMax; spare--) this.sinkOldest();
    wall.facing.copy(facing);
    wall.velocity.set(0, 0, 0);
    wall.ground = base.y;
    wall.stories = 1;
    wall.from = 0;
    wall.health = t.wallHealth;
    wall.serial = ++this.serial;
    this.enter(wall, 'rising');
    wall.position.y = base.y - t.wallHeight / 2;
    this.solidify(wall);
    return wall;
  }

  /** Rising and sinking; the moving phases are in wallMotion. */
  tick(dt: number): void {
    const t = this.tuning;
    for (const wall of this.all) {
      if (wall.phase === 'free') continue;
      wall.age += dt;
      if (wall.phase === 'rising') {
        const k = Math.min(1, wall.age / t.raiseTime);
        const top = wall.from + (this.height(wall) - wall.from) * (1 - (1 - k) ** 2);
        wall.position.y = wall.ground + top - this.height(wall) / 2;
        wall.box.move(wall.position);
        if (k >= 1) this.enter(wall, 'standing');
      } else if (wall.phase === 'sinking') {
        wall.position.y -= (this.height(wall) / SINK_TIME) * dt;
        wall.box.move(wall.position);
        if (wall.age >= SINK_TIME) this.free(wall);
      }
    }
  }

  enter(wall: Wall, phase: WallPhase): void {
    wall.phase = phase;
    wall.age = 0;
  }

  /** Gives it its collider where it is, and lets shots chip it. */
  solidify(wall: Wall): void {
    this.soften(wall);
    this.size.set(this.tuning.wallWidth, this.height(wall), this.tuning.wallThickness);
    wall.box.spawn(wall.position, this.size, wall.rotation);
    wall.off = this.combat.registerBreakable(wall.box.handle!, (damage, info) => this.chip(wall, damage, info));
  }

  /** Takes the collider away, keeping the wall. */
  soften(wall: Wall): void {
    wall.off?.();
    wall.off = null;
    wall.box.remove();
  }

  at(handle: number | null): Wall | null {
    if (handle === null) return null;
    return this.all.find((w) => w.phase !== 'free' && w.box.handle === handle) ?? null;
  }

  crumble(wall: Wall): void {
    if (wall.phase === 'free') return;
    this.onCrumble(wall);
    this.free(wall);
  }

  free(wall: Wall): void {
    this.soften(wall);
    wall.phase = 'free';
  }

  clear(): void {
    for (const wall of this.all) this.free(wall);
  }

  private sinkOldest(): void {
    let oldest: Wall | null = null;
    for (const w of this.all) {
      if (w.phase === 'rising' || w.phase === 'standing') {
        if (!oldest || w.serial < oldest.serial) oldest = w;
      }
    }
    if (!oldest) {
      // All of them are in motion: the oldest of those simply breaks.
      for (const w of this.all) {
        if (w.phase !== 'free' && w.phase !== 'sinking' && w.phase !== 'pulling' && w.phase !== 'carried'
          && (!oldest || w.serial < oldest.serial)) oldest = w;
      }
      if (oldest) this.crumble(oldest);
      return;
    }
    this.enter(oldest, 'sinking');
  }

  private chip(wall: Wall, damage: number, info?: CoverHit): void {
    if (info && this.burns(info.kind)) {
      this.onBurn(wall, info.dir);
      return;
    }
    wall.health -= damage;
    if (wall.health <= 0) this.crumble(wall);
  }
}
