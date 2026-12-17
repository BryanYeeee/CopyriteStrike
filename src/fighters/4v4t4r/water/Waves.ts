// Her waves as pure sim: they travel, hug the ground, stand and drain, or freeze into ramps.
import { Quaternion, Vector3 } from 'three';
import { SOLIDS } from '../../../physics/collisionGroups';
import { createHit, type PhysicsWorld } from '../../../physics/PhysicsWorld';
import { TemporaryHull } from '../../../physics/TemporaryHull';
import type { WaterTuning } from './tuning';

export const WAVE_SLOTS = 12;
export type WaveState = 'free' | 'moving' | 'standing' | 'draining' | 'ice';

export interface Wave {
  state: WaveState;
  /** The middle of its footprint, on the ground. */
  readonly position: Vector3;
  readonly dir: Vector3;
  speed: number;
  /** Seconds in this state. */
  age: number;
  /** How long it stands before draining. */
  stand: number;
  serial: number;
  /** Times the tuned width, length and height. */
  size: number;
  /** Seconds until the frost reaches it, or null. */
  freezeIn: number | null;
  readonly struck: Set<string>;
}

/** Gap between her feet and a new wave's near edge (m). */
const SPAWN_GAP = 1.2;
const MAX_DROP = 6;
/** It has reached its end once it slows to this share of its launch speed. */
const SPENT = 0.5;
/** A rise this tall is a wall (m). */
const MAX_STEP_UP = 0.6;
/** How fast the water pours down a drop (m/s). */
const POUR = 15;
const WALKABLE = Math.cos((35 * Math.PI) / 180);
const DOWN = new Vector3(0, -1, 0);
const UP = new Vector3(0, 1, 0);

const hit = createHit();
const from = new Vector3();
const next = new Vector3();
const turn = new Quaternion();
const points = new Float32Array(18);

export class Waves {
  readonly all: Wave[] = Array.from({ length: WAVE_SLOTS }, () => ({
    state: 'free', position: new Vector3(), dir: new Vector3(0, 0, -1), speed: 0, age: 0, stand: 0,
    serial: 0, size: 1, freezeIn: null, struck: new Set<string>(),
  }));
  private readonly hulls: TemporaryHull[];
  private serial = 0;

  constructor(private readonly physics: PhysicsWorld, private readonly tuning: WaterTuning) {
    this.hulls = this.all.map(() => new TemporaryHull(physics));
  }

  /** A new wave ahead of `feet`; null if there is no floor or room for it. */
  spawn(feet: Vector3, dir: Vector3, size = 1): Wave | null {
    const t = this.tuning;
    from.copy(feet).y += 0.6;
    const reach = SPAWN_GAP + t.waveLength * size / 2;
    if (this.physics.raycast(from, dir, reach, SOLIDS, hit)) return null;
    next.copy(from).addScaledVector(dir, reach);
    if (!this.physics.raycast(next, DOWN, 0.6 + MAX_DROP, SOLIDS, hit)) return null;
    const wave = this.claim();
    wave.state = 'moving';
    wave.position.copy(next).y -= hit.distance;
    wave.dir.copy(dir);
    wave.speed = t.waveSpeed;
    wave.age = 0;
    wave.stand = t.waveStand;
    wave.serial = ++this.serial;
    wave.freezeIn = null;
    wave.size = size;
    wave.struck.clear();
    return wave;
  }

  tick(dt: number): void {
    const t = this.tuning;
    for (let i = 0; i < this.all.length; i++) {
      const wave = this.all[i]!;
      if (wave.state === 'free') continue;
      wave.age += dt;
      if (wave.state === 'moving') this.travel(wave, dt);
      else if (wave.state === 'standing' && wave.age >= wave.stand) this.drain(i);
      else if (wave.state === 'draining' && wave.age >= t.waveDrain) wave.state = 'free';
      else if (wave.state === 'ice' && wave.age >= t.iceLife) {
        this.hulls[i]!.remove();
        this.water(wave, this.tuning.thawStand);
      }
    }
  }

  /** Turns a wave to ice where it is. */
  freeze(i: number): boolean {
    const wave = this.all[i]!;
    const t = this.tuning;
    const w = t.waveWidth * wave.size / 2;
    const l = t.waveLength * wave.size / 2;
    const lip = t.waveLip * wave.size;
    // Local -Z is its travel: nothing at her side, the lip at the far end.
    points.set([-w, -0.05, l, w, -0.05, l, -w, -0.05, -l, w, -0.05, -l, -w, lip, -l, w, lip, -l]);
    turn.setFromAxisAngle(UP, Math.atan2(-wave.dir.x, -wave.dir.z));
    wave.freezeIn = null;
    if (!this.hulls[i]!.place(points, wave.position, turn)) return false;
    wave.state = 'ice';
    wave.speed = 0;
    wave.age = 0;
    return true;
  }

  thaw(i: number): void {
    this.hulls[i]!.remove();
    this.water(this.all[i]!, this.tuning.thawStand);
  }

  /** The ice wave with this collider, or null. */
  iceAt(handle: number | null): Wave | null {
    if (handle === null) return null;
    for (let i = 0; i < this.all.length; i++) {
      if (this.all[i]!.state === 'ice' && this.hulls[i]!.handle === handle) return this.all[i]!;
    }
    return null;
  }

  clear(): void {
    for (let i = 0; i < this.all.length; i++) {
      this.hulls[i]!.remove();
      this.all[i]!.state = 'free';
    }
  }

  private water(wave: Wave, stand: number): void {
    wave.state = 'standing';
    wave.age = 0;
    wave.stand = stand;
  }

  private drain(i: number): void {
    const wave = this.all[i]!;
    this.hulls[i]!.remove();
    wave.state = 'draining';
    wave.age = 0;
  }

  private travel(wave: Wave, dt: number): void {
    const step = wave.speed * dt;
    const front = this.tuning.waveLength * wave.size / 2;
    from.copy(wave.position).y += 0.5;
    if (this.physics.raycast(from, wave.dir, front + step, SOLIDS, hit) && hit.normal.y < WALKABLE) {
      this.stop(wave);
      return;
    }
    next.copy(wave.position).addScaledVector(wave.dir, step);
    from.copy(next).y += 1.2;
    if (!this.physics.raycast(from, DOWN, 1.2 + MAX_DROP, SOLIDS, hit)) {
      wave.state = 'draining';
      wave.age = 0;
      return;
    }
    const floor = from.y - hit.distance;
    if (hit.normal.y < WALKABLE || floor > wave.position.y + MAX_STEP_UP) {
      this.stop(wave);
      return;
    }
    wave.position.set(next.x, Math.max(floor, wave.position.y - POUR * dt), next.z);
    wave.speed = Math.max(0, wave.speed - this.tuning.waveDecel * dt);
    if (wave.speed <= this.tuning.waveSpeed * SPENT) this.stop(wave);
  }

  private stop(wave: Wave): void {
    wave.speed = 0;
    this.water(wave, this.tuning.waveStand);
  }

  /** A free slot; past the limit, the oldest one drains first. */
  private claim(): Wave {
    const max = Math.min(WAVE_SLOTS, this.tuning.waveMax);
    let live = 0;
    let oldest = -1;
    for (let i = 0; i < this.all.length; i++) {
      const state = this.all[i]!.state;
      if (state === 'free' || state === 'draining') continue;
      live++;
      if (oldest < 0 || this.all[i]!.serial < this.all[oldest]!.serial) oldest = i;
    }
    if (live >= max && oldest >= 0) this.drain(oldest);
    const free = this.all.find((w) => w.state === 'free');
    if (free) return free;
    // Every slot is busy draining: reuse the one furthest along.
    let worn = this.all[0]!;
    for (const w of this.all) if (w.state === 'draining' && w.age > worn.age) worn = w;
    return worn;
  }
}
