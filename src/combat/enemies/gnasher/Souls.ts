// What a dead Gnasher leaves: a soul that hangs a moment, then flies to the player and heals.
import { Vector3 } from 'three';

const POOL = 200;
/** It hangs this long (s), then homes, ever faster (m/s²). */
const HANG = 0.4;
const PULL = 70;
const REACH = 0.7;
const FALL = 18;

const _to = new Vector3();

export class Souls {
  readonly positions = Array.from({ length: POOL }, () => new Vector3());
  readonly previous = Array.from({ length: POOL }, () => new Vector3());
  /** Seconds since it dropped; below zero is a free slot. */
  readonly age = new Float32Array(POOL).fill(-1);
  live = 0;
  private readonly velocities = Array.from({ length: POOL }, () => new Vector3());
  private next = 0;

  drop(x: number, y: number, z: number, vx: number, vz: number): void {
    const i = this.next;
    this.next = (i + 1) % POOL;
    if (this.age[i] < 0) this.live++;
    this.age[i] = 0;
    this.positions[i].set(x, y, z);
    this.previous[i].set(x, y, z);
    this.velocities[i].set(vx, 6, vz);
  }

  tick(dt: number, target: Vector3, collect: (at: Vector3) => void): void {
    if (!this.live) return;
    for (let i = 0; i < POOL; i++) {
      if (this.age[i] < 0) continue;
      const p = this.positions[i], v = this.velocities[i];
      this.previous[i].copy(p);
      this.age[i] += dt;
      const homing = this.age[i] - HANG;
      if (homing < 0) {
        v.y -= FALL * dt;
        v.multiplyScalar(Math.exp(-3 * dt));
      } else {
        const distance = _to.subVectors(target, p).length();
        const speed = 4 + PULL * homing;
        if (distance < REACH || distance <= speed * dt) {
          this.age[i] = -1;
          this.live--;
          collect(p);
          continue;
        }
        v.lerp(_to.multiplyScalar(speed / distance), 1 - Math.exp(-14 * dt));
      }
      p.addScaledVector(v, dt);
      if (p.y < 0.3) {
        p.y = 0.3;
        v.y = Math.abs(v.y) * 0.4;
      }
    }
  }

  clear(): void {
    this.age.fill(-1);
    this.live = 0;
  }
}
