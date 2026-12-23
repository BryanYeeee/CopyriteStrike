// Everything cloudy and haloed about J Christ's movement (docs/characters/j-christ.md §4.2):
// the burst under a cloud jump, the nimbus he rides while running, its halo, and the glow
// he gets while ascending. World space except the glow. Presentation only.
import { nightSource } from '../../../render/NightLights';
import * as THREE from 'three';
import { clamp, damp } from '../../../core/math';
import { AscendAura } from './ascendAura';
import { CloudEffect, type CloudTuning } from './cloud';
import { acquirePuffs, hash, releasePuffs } from './puffs';
import type { CloudRideTuning } from './rideTuning';

/** A flat-bottomed cumulus: x, z, radius, and a layer (0 base, 1 piled on top). */
const CUMULUS: readonly (readonly [number, number, number, number])[] = [
  [0, 0, 0.3, 0], [-0.4, 0.05, 0.24, 0], [0.4, 0.05, 0.24, 0], [-0.2, -0.22, 0.22, 0], [0.2, -0.22, 0.22, 0],
  [-0.2, 0.26, 0.22, 0], [0.2, 0.26, 0.22, 0], [-0.62, 0.15, 0.15, 0], [0.62, 0.15, 0.15, 0],
  [-0.18, 0, 0.2, 1], [0.2, 0.02, 0.2, 1], [0, -0.12, 0.17, 1],
];
const OVAL = CUMULUS.length;
const TAIL = 4;
const SHED = 6;
const GOLD = 0xffe08a;
const _m = new THREE.Matrix4();
const _p = new THREE.Vector3();
const _s = new THREE.Vector3();
const IDENTITY = new THREE.Quaternion();

export interface RideFrame {
  dt: number;
  time: number;
  /** Feet, world. */
  feet: THREE.Vector3;
  yaw: number;
  /** 0 or 1, from `rideGoal`. */
  goal: number;
  sprinting: boolean;
  grounded: boolean;
  /** The body's height, for the halo. */
  height: number;
}

export class CloudRide {
  /** The scene-level group: jump clouds, nimbus puffs, halo. */
  readonly root = new THREE.Group();
  readonly aura = new AscendAura();
  private readonly jump: CloudEffect;
  private readonly puffs = acquirePuffs();
  private readonly mesh = new THREE.InstancedMesh(this.puffs.geometry, this.puffs.material, OVAL + TAIL + SHED);
  private readonly halo: THREE.Mesh<THREE.TorusGeometry, THREE.MeshBasicMaterial>;
  /** 0..1 how much of the cloud is out. */
  level = 0;
  private bob = 0;
  private shedClock = 0;
  private shedIndex = 0;
  private readonly shed = Array.from({ length: SHED }, () => ({ age: Infinity, x: 0, y: 0, z: 0 }));

  constructor(private readonly tuning: CloudRideTuning, cloudTuning: CloudTuning) {
    this.jump = new CloudEffect(cloudTuning);
    this.mesh.frustumCulled = false;
    this.mesh.count = 0;
    this.halo = new THREE.Mesh(
      new THREE.TorusGeometry(1, 0.07, 8, 28),
      new THREE.MeshBasicMaterial({
        color: GOLD, transparent: true, opacity: 0, depthWrite: false, blending: THREE.AdditiveBlending,
      }),
    );
    this.halo.rotation.x = Math.PI / 2; // flat: nothing is ever drawn inside it
    nightSource(this.halo, 0xffd773, 4, 5, this.halo.material);
    this.halo.visible = false;
    this.root.add(this.jump.root, this.mesh, this.halo);
  }

  /** The rig root rises by this much, on top of nothing else (the board has its own lift). */
  get lift(): number {
    return this.level * (this.tuning.rideHeight + this.bob);
  }

  /** The cloud-jump burst, at his feet. */
  spawnJump(feet: THREE.Vector3): void {
    this.jump.spawn(feet);
  }

  /** Where the ride's glow attaches: the rig's root. */
  mount(parent: THREE.Object3D): void {
    parent.add(this.aura.root);
  }

  update(f: RideFrame): void {
    const t = this.tuning;
    const was = this.level;
    this.level = damp(this.level, f.goal, 1 / Math.max(t.rideBlend, 1e-3) * 3, f.dt);
    if (Math.abs(this.level - f.goal) < 0.002) this.level = f.goal;
    // Leaving the ground at speed: what is left of the cloud stays behind as a burst.
    if (!f.grounded && was > 0.6 && this.level < was) this.jump.spawn(f.feet);
    this.jump.update(f.dt);
    this.bob = Math.sin(f.time * t.rideBobRate * Math.PI * 2) * t.rideBob;
    this.drawNimbus(f);
    this.drawHalo(f);
  }

  private drawNimbus(f: RideFrame): void {
    const t = this.tuning;
    const k = this.level;
    this.mesh.visible = k > 0.01 || this.shed.some((s) => s.age < 0.6);
    if (!this.mesh.visible) { this.mesh.count = 0; return; }
    const sin = Math.sin(f.yaw);
    const cos = Math.cos(f.yaw);
    // Ride-local: x to his right, z behind him.
    const place = (x: number, y: number, z: number, size: number, i: number) => {
      _p.set(f.feet.x + x * cos + z * sin, f.feet.y + y, f.feet.z - x * sin + z * cos);
      this.mesh.setMatrixAt(i, _m.compose(_p, IDENTITY, _s.setScalar(size)));
    };
    let n = 0;
    for (let i = 0; i < OVAL; i++) {
      const [x, z, r, layer] = CUMULUS[i]!;
      // Feet sink a little into the top; each puff swells and settles on its own.
      const swell = 1 + 0.06 * Math.sin(f.time * 2.2 + i * 1.9);
      const y = this.lift + 0.04 - r * (layer ? 0.5 : 1.0);
      place(x, y, z, r * swell * k, n++);
    }
    // A short tapering trail straight back.
    for (let i = 0; i < TAIL; i++) {
      const u = (i + 1) / TAIL;
      place(0, this.lift - 0.12, 0.45 + u * t.rideTail * 0.6, 0.19 * (1 - u * 0.65) * k, n++);
    }
    // While sprinting, small puffs shed from the tail and fade.
    this.shedClock -= f.dt;
    if (f.sprinting && k > 0.5 && this.shedClock <= 0) {
      this.shedClock = 0.09;
      const s = this.shed[this.shedIndex]!;
      this.shedIndex = (this.shedIndex + 1) % SHED;
      s.age = 0;
      s.x = (hash(this.shedIndex, 7) - 0.5) * 0.3;
      s.y = this.lift;
      s.z = 0.4 + t.rideTail * 0.6;
    }
    for (const s of this.shed) {
      s.age += f.dt;
      const life = clamp(s.age / 0.6, 0, 1);
      place(s.x, s.y + life * 0.15, s.z + life * 0.5, s.age < 0.6 ? 0.12 * (1 - life) : 0, n++);
    }
    this.mesh.count = n;
    this.mesh.instanceMatrix.needsUpdate = true;
  }

  private drawHalo(f: RideFrame): void {
    const t = this.tuning;
    const k = this.level;
    this.halo.visible = k > 0.01 && t.haloGlow > 0;
    if (!this.halo.visible) return;
    this.halo.position.set(f.feet.x, f.feet.y + this.lift + f.height + t.haloHeight, f.feet.z);
    this.halo.scale.setScalar(t.haloSize);
    this.halo.material.opacity = Math.min(1, 0.7 * k * t.haloGlow);
  }

  dispose(): void {
    this.root.removeFromParent();
    this.jump.dispose();
    this.aura.dispose();
    this.mesh.dispose();
    this.halo.geometry.dispose();
    this.halo.material.dispose();
    releasePuffs();
  }
}
