// Smoke clouds: a fixed pool of spheres that block every aim but their owner's.
import { publishInstances } from '../vfx/instances';
import {
  BoxGeometry, InstancedMesh, Matrix4, MeshBasicMaterial, Quaternion, Euler, Vector3, Color,
} from 'three';
import type { CombatWorld } from '../../../combat/CombatWorld';
import { noise } from '../../../vfx/EnergyParticles';
import type { StanceTuning } from './tuning';

export const CLOUDS = 40;
const PUFFS = 46;
const GROW = 0.3;
const THIN = 0.8;

const place = new Vector3();
const scale = new Vector3();
const turn = new Quaternion();
const spin = new Euler();
const matrix = new Matrix4();
const gap = new Vector3();
const way = new Vector3();

export class Smoke {
  readonly clouds = Array.from({ length: CLOUDS }, () => ({ position: new Vector3(), age: 0, size: 1, alive: false }));
  readonly mesh = new InstancedMesh(new BoxGeometry(1, 1, 1),
    new MeshBasicMaterial({ transparent: true, opacity: 0.5, depthWrite: false }), CLOUDS * PUFFS);
  private tuning!: StanceTuning;
  private next = 0;
  private time = 0;
  private off: () => void = () => {};

  constructor() {
    this.mesh.frustumCulled = false;
    this.mesh.count = 0;
    this.mesh.userData.skipSoulMask = true;
    const dark = new Color(0x3a3a3f);
    const pale = new Color(0x8a8a90);
    const shade = new Color();
    for (let i = 0; i < CLOUDS * PUFFS; i++) this.mesh.setColorAt(i, shade.lerpColors(dark, pale, noise(i + 2)));
  }

  init(tuning: StanceTuning, combat: CombatWorld, ownerId: string): void {
    this.tuning = tuning;
    this.off = combat.addSightBlocker((origin, dir, max) => this.blocked(origin, dir, max), ownerId);
  }

  add(at: Vector3, size = 1): void {
    const cloud = this.clouds[this.next]!;
    this.next = (this.next + 1) % CLOUDS;
    cloud.position.copy(at);
    cloud.age = 0;
    cloud.size = size;
    cloud.alive = true;
  }

  tick(dt: number): void {
    for (const cloud of this.clouds) {
      if (!cloud.alive) continue;
      cloud.age += dt;
      if (cloud.age >= this.tuning.smokeLife - 1e-9) cloud.alive = false;
    }
  }

  /** Where the line first meets a cloud, or `max`. */
  blocked(origin: Vector3, dir: Vector3, max: number): number {
    let nearest = max;
    for (const cloud of this.clouds) {
      if (!cloud.alive) continue;
      const r = this.tuning.smokeRadius * cloud.size;
      gap.subVectors(cloud.position, origin);
      const along = gap.dot(dir);
      const off = gap.lengthSq() - along * along;
      if (off > r * r) continue;
      const half = Math.sqrt(r * r - off);
      if (along + half < 0) continue;
      nearest = Math.min(nearest, Math.max(0, along - half));
    }
    return nearest;
  }

  /** Whether `point` is inside a cloud, or behind one as seen from `eye`. */
  hides(eye: Vector3, point: Vector3): boolean {
    way.subVectors(point, eye);
    const distance = way.length();
    return distance > 1e-6 && this.blocked(eye, way.divideScalar(distance), distance) < distance;
  }

  present(dt: number): void {
    this.time += dt;
    this.mesh.count = 0;
    const t = this.tuning;
    let i = 0;
    for (const cloud of this.clouds) {
      if (!cloud.alive) continue;
      const size = t.smokeRadius * cloud.size * Math.min(1, 0.3 + cloud.age / GROW)
        * Math.min(1, (t.smokeLife - cloud.age) / THIN);
      for (let j = 0; j < PUFFS; j++, i++) {
        const angle = j * 2.4 + this.time * 0.3;
        const up = 1 - 2 * ((j + 0.5) / PUFFS);
        const out = Math.sqrt(1 - up * up) * size * (0.35 + 0.5 * noise(j));
        place.set(Math.cos(angle) * out, up * size * 0.7 + cloud.age * 0.15, Math.sin(angle) * out).add(cloud.position);
        turn.setFromEuler(spin.set(noise(j) * 3, angle, noise(j + 4)));
        this.mesh.setMatrixAt(this.mesh.count++,
          matrix.compose(place, turn, scale.setScalar(size * (0.28 + 0.24 * noise(j + 8)))));
      }
    }
    publishInstances(this.mesh);
  }

  reset(): void {
    for (const cloud of this.clouds) cloud.alive = false;
    this.mesh.count = 0;
  }

  dispose(): void {
    this.off();
    this.mesh.dispose();
    this.mesh.geometry.dispose();
    this.mesh.material.dispose();
  }
}
