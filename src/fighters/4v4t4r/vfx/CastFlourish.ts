// What the air around her does: each stance's opening, the water casts, and the tailwind. Render only.
import { publishInstances } from './instances';
import { nightSource } from '../../../render/NightLights';
import {
  ConeGeometry, DodecahedronGeometry, Euler, Group, InstancedMesh, Matrix4, MeshStandardMaterial, Quaternion, Vector3,
} from 'three';
import { EnergyParticles, noise } from '../../../vfx/EnergyParticles';
import { windCoil } from '../../../vfx/wind';
import type { Element } from '../movementProfiles';

export type Flourish = Element | 'wave' | 'freeze';
const LIFE: Record<Flourish, number> = { air: 0.8, water: 0.9, earth: 0.8, fire: 0.8, wave: 0.35, freeze: 0.7 };
const TAU = Math.PI * 2;
const UP = new Vector3(0, 1, 0);
const point = new Vector3();
const scale = new Vector3();
const axis = new Vector3();
const turn = new Quaternion();
const spin = new Euler();
const matrix = new Matrix4();

export class CastFlourish {
  readonly root = new Group();
  private readonly particles = new EnergyParticles(2000);
  private readonly rocks = new InstancedMesh(new DodecahedronGeometry(0.5, 0),
    new MeshStandardMaterial({ color: 0x8d7454, roughness: 1, flatShading: true }), 40);
  private readonly ice = new InstancedMesh(new ConeGeometry(0.5, 1, 5), new MeshStandardMaterial({
    color: 0xcdf3ff, emissive: 0x2a6f9a, roughness: 0.2, flatShading: true, transparent: true, opacity: 0.85,
  }), 40);
  private readonly casts = Array.from({ length: 4 }, () => ({ kind: 'air' as Flourish, at: new Vector3(), yaw: 0, age: 9 }));
  private next = 0;
  private readonly spill = nightSource(this.particles.mesh, 0xff7722, 25, 9);
  private time = 0;

  constructor() {
    for (const mesh of [this.rocks, this.ice, this.particles.mesh]) {
      mesh.frustumCulled = false;
      mesh.userData.skipSoulMask = true;
      this.root.add(mesh);
    }
    this.rocks.count = this.ice.count = 0;
  }

  /** Whether an opening or a cast is still playing. */
  get busy(): boolean { return this.casts.some((c) => c.age < LIFE[c.kind]); }

  cast(kind: Flourish, at: Vector3, yaw: number): void {
    const slot = this.casts[this.next]!;
    this.next = (this.next + 1) % this.casts.length;
    slot.kind = kind;
    slot.at.copy(at);
    slot.yaw = yaw;
    slot.age = 0;
  }

  update(at: Vector3, velocity: number, tailwind: boolean, dt: number): void {
    this.time += dt;
    this.particles.clear(this.time);
    this.rocks.count = this.ice.count = 0;
    this.spill.gain = 0;
    for (const c of this.casts) {
      if (c.age >= LIFE[c.kind]) continue;
      c.age += dt;
      const t = Math.min(1, c.age / LIFE[c.kind]);
      if (c.kind === 'fire') {
        this.spill.from.copy(at).y += 1;
        this.spill.gain = Math.max(this.spill.gain, 1 - t);
      }
      // Openings stay with her; water casts stay where they were thrown.
      this.draw(c.kind, c.kind === 'air' || c.kind === 'water' || c.kind === 'earth' || c.kind === 'fire' ? at : c.at, c.yaw, t);
    }
    if (tailwind) this.tailwind(at, velocity);
    this.particles.flush();
    publishInstances(this.rocks);
    publishInstances(this.ice);
  }

  reset(): void {
    for (const c of this.casts) c.age = 9;
    this.particles.clear();
    this.rocks.count = this.ice.count = 0;
  }

  dispose(): void {
    this.particles.dispose();
    for (const mesh of [this.rocks, this.ice]) {
      mesh.dispose();
      mesh.geometry.dispose();
      (mesh.material as MeshStandardMaterial).dispose();
    }
  }

  /** Two winding currents up her body, and streaks left behind at speed. */
  private tailwind(at: Vector3, speed: number): void {
    for (let i = 0; i < 2; i++) {
      point.copy(at).y += 0.1 + i * 0.15;
      windCoil(this.particles, point, UP, this.time * 7 + i * Math.PI, 2.2, 1.15 - i * 0.2, 0.65 + i * 0.2, 1.6, 0.13, 0.8);
    }
    point.copy(at).y += 0.08;
    windCoil(this.particles, point, UP, -this.time * 11, 0.15, 1.3, 0.8, 1, 0.1, 0.55);
    const drift = Math.min(1, speed / 14);
    for (let i = 0; i < 26; i++) {
      const k = (noise(i) + this.time * (0.8 + drift)) % 1;
      const angle = noise(i + 17) * TAU + k * 4;
      const out = 0.7 + noise(i + 31) * 0.8;
      this.particles.particle(at.x + Math.cos(angle) * out, at.y + 0.2 + noise(i + 5) * 1.8 + k * 0.5,
        at.z + Math.sin(angle) * out, 0.07, 'wind', 1, Math.sin(Math.PI * k) * 0.8,
        -Math.sin(angle) * 0.5, 0.15, Math.cos(angle) * 0.5);
    }
  }

  private draw(kind: Flourish, at: Vector3, yaw: number, t: number): void {
    const fade = 1 - t * t;
    if (kind === 'air') {
      for (let i = 0; i < 3; i++) {
        point.copy(at).y += 0.15 + i * 0.35;
        windCoil(this.particles, point, UP, t * 16 + i * 2.1, 1.6 * (0.4 + t), 0.3 + t * 2.4, 0.2 + t * 1.6, 1.4, 0.2, fade);
      }
    } else if (kind === 'water') {
      // A rising double helix that opens into a ring overhead.
      for (let i = 0; i < 90; i++) {
        const k = i / 90;
        const angle = k * 9 + t * 11 + (i % 2) * Math.PI;
        const radius = 1.5 - 0.7 * Math.sin(Math.PI * k) + t * t * 1.2;
        this.particles.particle(at.x + Math.cos(angle) * radius, at.y + k * 2.8 * Math.min(1, t * 2),
          at.z + Math.sin(angle) * radius, 0.3 * (1 - k * 0.6), 'water', 1 - k, fade,
          -Math.sin(angle), 0.5, Math.cos(angle));
      }
    } else if (kind === 'fire') {
      for (let i = 0; i < 110; i++) {
        const angle = (i / 110) * TAU + t * 5;
        const radius = 0.5 + Math.min(1, t * 1.8) * 2.1 + noise(i) * 0.3;
        const lick = noise(i + 9) * (0.4 + Math.sin(Math.PI * t) * 1.6);
        this.particles.particle(at.x + Math.cos(angle) * radius, at.y + 0.15 + lick, at.z + Math.sin(angle) * radius,
          0.34 * (1 - t * 0.6), 'fire', 1 - noise(i + 3) * 0.6, fade, 0, 1, 0);
      }
    } else if (kind === 'earth') {
      // Stones wrench out of the ground and fly into the armour.
      for (let i = 0; i < 24; i++) {
        const angle = i * 2.4;
        const far = (1.4 + noise(i) * 1.6) * (1 - t * t) + 0.2;
        point.set(at.x + Math.cos(angle) * far, at.y + Math.sin(Math.PI * Math.min(1, t * 0.9)) * (1 + noise(i + 7) * 1.4) + t * t,
          at.z + Math.sin(angle) * far);
        turn.setFromEuler(spin.set(angle + t * 9, angle, t * 6));
        this.rocks.setMatrixAt(this.rocks.count++,
          matrix.compose(point, turn, scale.setScalar((0.22 + noise(i + 3) * 0.3) * (1 - t ** 4))));
      }
    } else if (kind === 'freeze') {
      // Frost cracks outward in a ring of spikes.
      const grow = Math.min(1, t * 5);
      for (let i = 0; i < 18; i++) {
        const angle = (i / 18) * TAU + 0.2;
        const far = 0.8 + grow * (1 + noise(i) * 0.8);
        const tall = (0.5 + noise(i + 11) * 0.9) * grow * (1 - t ** 3);
        point.set(at.x + Math.cos(angle) * far, at.y + tall * 0.4, at.z + Math.sin(angle) * far);
        axis.set(Math.cos(angle) * 0.6, 1, Math.sin(angle) * 0.6).normalize();
        turn.setFromUnitVectors(UP, axis);
        this.ice.setMatrixAt(this.ice.count++, matrix.compose(point, turn, scale.set(tall * 0.35, tall, tall * 0.35)));
      }
      for (let i = 0; i < 60; i++) {
        const angle = i * 2.4;
        const far = 0.5 + t * (2.5 + noise(i) * 2);
        this.particles.particle(at.x + Math.cos(angle) * far, at.y + 0.2 + noise(i + 4) * 1.5,
          at.z + Math.sin(angle) * far, 0.09, 'wind', 1, fade, Math.cos(angle), 0, Math.sin(angle));
      }
    } else {
      // The push throws a fan of spray ahead of her palms.
      for (let i = 0; i < 70; i++) {
        const spread = (noise(i) - 0.5) * 1.8;
        const far = 0.6 + t * (2 + noise(i + 6) * 2.5);
        const dx = -Math.sin(yaw + spread);
        const dz = -Math.cos(yaw + spread);
        this.particles.particle(at.x + dx * far, at.y + 1.1 + Math.sin(Math.PI * t) * noise(i + 8) - t * 0.8,
          at.z + dz * far, 0.22 * (1 - t), 'water', noise(i + 1), fade, dx, 0.2, dz);
      }
    }
  }
}
