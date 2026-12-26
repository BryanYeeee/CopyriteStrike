// Draws the pool: one instanced mesh per kind, interpolated and turned along its flight.
import type { NightLights } from '../render/NightLights';
import * as THREE from 'three';
import { mergeGeometries } from 'three/addons/utils/BufferGeometryUtils.js';
import { POOL_SIZE, type Projectile, type ProjectileKind, type Projectiles } from '../combat/Projectiles';
import { SIM_DT } from '../core/constants';
import { EnergyParticles } from './EnergyParticles';
import { blockRock } from './faceted';
import { waterShot } from './water';
import { windBall, windCoil } from './wind';
import { energyJet, JET_CAPACITY } from './energyJet';
import { PALETTE } from '../render/atmosphere';
import type { VfxTuning } from './tuning';

const Z_AXIS = new THREE.Vector3(0, 0, 1);
const _position = new THREE.Vector3();
const _scale = new THREE.Vector3();
const _dir = new THREE.Vector3();
const _quat = new THREE.Quaternion();
const _matrix = new THREE.Matrix4();
const Y_AXIS = new THREE.Vector3(0, 1, 0);
const _spin = new THREE.Quaternion();
/** Pages turn this fast (rad/s). */
const SHEET_SPIN = 14;

/**
 * A length of web one metre long, head at the origin and trailing toward −Z: a tapered core
 * with two threads wound round it. Across, it is already in metres.
 */
function strandGeometry(): THREE.BufferGeometry {
  const core = new THREE.CylinderGeometry(0.028, 0.008, 1, 5, 1, true)
    .rotateX(Math.PI / 2)
    .translate(0, 0, -0.5);
  const thread = (phase: number) => {
    const points = Array.from({ length: 17 }, (_, i) => {
      const t = i / 16;
      const turn = phase + t * Math.PI * 3;
      const reach = 0.075 * Math.sin(Math.PI * Math.min(1, 0.1 + t * 0.9));
      return new THREE.Vector3(Math.cos(turn) * reach, Math.sin(turn) * reach, -t);
    });
    return new THREE.TubeGeometry(new THREE.CatmullRomCurve3(points), 24, 0.009, 3);
  };
  return mergeGeometries([core, thread(0), thread(Math.PI)]);
}

/** Blinks per second. */
const BLINK_RATE = 8;

export class ProjectileView {
  readonly root = new THREE.Group();
  private readonly projectiles: readonly Projectile[];
  private remoteKinds = 0;
  private readonly meshes = new Map<string, THREE.InstancedMesh>();
  private readonly ball = new THREE.SphereGeometry(1, 8, 6);
  private readonly strand = strandGeometry();
  private readonly rock = blockRock();
  private energy?: EnergyParticles;
  private readonly lights = new THREE.InstancedMesh(
    new THREE.SphereGeometry(0.09, 8, 6), new THREE.MeshBasicMaterial({ color: PALETTE.accent }), 8,
  );
  private readonly material = new THREE.MeshBasicMaterial({ color: PALETTE.web });
  private readonly sheet = new THREE.PlaneGeometry(1.2, 1.6).rotateX(-Math.PI / 2); // lies flat, normal up
  private readonly tinted = new Map<number, THREE.MeshBasicMaterial>();

  constructor(projectiles: Projectiles, private readonly tuning: VfxTuning, remote?: Projectiles) {
    this.projectiles = remote ? [...projectiles.all, ...remote.all] : projectiles.all;
  }

  update(alpha: number, lights?: NightLights): void {
    if (this.lights.parent !== this.root) this.root.add(this.lights);
    this.lights.frustumCulled = false;
    this.lights.count = 0;
    this.energy?.clear();
    for (const mesh of this.meshes.values()) mesh.count = 0;
    for (const p of this.projectiles) {
      if (!p.alive) continue;
      _position.lerpVectors(p.previous, p.position, alpha);
      if (p.kind.fireLight) lights?.add(_position, 0xff7822, p.kind.fireLight, 10);
      if (p.kind.look === 'hidden') continue;
      if (p.kind.look === 'flame') lights?.add(_position, 0xff7621, 21, 9);
      if (p.kind.look === 'bolt') lights?.add(_position, PALETTE.electric, 16, 8);
      const speed = p.velocity.length();
      if (p.kind.look === 'bolt' || p.kind.look === 'flame' || p.kind.look === 'burst' || p.kind.look === 'water') {
        if (!this.energy) {
          this.energy = new EnergyParticles(POOL_SIZE * JET_CAPACITY);
          this.root.add(this.energy.mesh);
        }
        const electric = p.kind.look === 'bolt';
        const age = Math.max(0, p.age - (1 - alpha) * SIM_DT);
        _dir.copy(p.velocity).normalize().negate();
        if (p.kind.look === 'water') {
          waterShot(this.energy, _position, _dir, Math.min(speed * age, 2.6), age);
          continue;
        }
        if (p.kind.look === 'burst') {
          const phase = age * 21;
          windBall(this.energy, _position, Y_AXIS, p.kind.radius * 1.75, phase);
          windCoil(this.energy, _position, _dir, phase, Math.min(speed * age, 2.4), 0.18, 0.55, 2.1, 0.11, 0.95);
          continue;
        }
        const length = Math.min(speed * age, (electric ? 8 : 3.4) * (1 + p.power * 0.6));
        const radius = p.kind.radius * 1.8 * (1 + 0.35 * p.power);
        energyJet(this.energy, _position, _dir,
          length, radius, age + p.serial, electric);
        continue;
      }
      if (p.visualOnly && !this.meshes.has(p.kind.id)) {
        if (this.remoteKinds >= 64) continue;
        this.remoteKinds++;
      }
      const mesh = this.meshFor(p.kind);
      if (speed > 0) _quat.setFromUnitVectors(Z_AXIS, _dir.copy(p.velocity).divideScalar(speed));
      if (p.kind.strand) {
        const width = this.tuning.webStrandWidth;
        // Never longer than it has flown, so it starts at the hand.
        _scale.set(width, width, Math.min(this.tuning.webStrandLength, speed * p.age));
      } else _scale.setScalar(p.kind.radius);
      if (p.kind.look === 'rock') _quat.multiply(_spin.setFromAxisAngle(Y_AXIS, p.age * 7));
      if (p.kind.look === 'sheet') {
        // Spins flat, like a thrown card.
        _quat.multiply(_spin.setFromAxisAngle(Y_AXIS, p.age * SHEET_SPIN));
      }
      mesh.setMatrixAt(mesh.count++, _matrix.compose(_position, _quat, _scale));
      if (p.kind.blink && this.lights.count < 8 && Math.floor(p.age * BLINK_RATE) % 2 === 0) {
        _position.y += p.kind.radius;
        lights?.add(_position, PALETTE.accent, 0.65, 2);
        this.lights.setMatrixAt(this.lights.count++, _matrix.makeTranslation(_position));
      }
    }
    this.energy?.flush();
    this.lights.instanceMatrix.needsUpdate = true;
    for (const mesh of this.meshes.values()) {
      mesh.visible = mesh.count > 0;
      mesh.instanceMatrix.needsUpdate = true;
    }
  }

  private materialFor(kind: ProjectileKind): THREE.Material {
    if (kind.look === 'rock') {
      return new THREE.MeshStandardMaterial({ color: kind.tint, roughness: 0.85 });
    }
    if (kind.tint === undefined && kind.look !== 'sheet') return this.material;
    const color = kind.tint ?? PALETTE.web;
    const key = kind.look === 'sheet' ? -1 - color : color;
    let material = this.tinted.get(key);
    if (!material) {
      material = new THREE.MeshBasicMaterial({ color, side: THREE.DoubleSide });
      this.tinted.set(key, material);
    }
    return material;
  }

  private meshFor(kind: ProjectileKind): THREE.InstancedMesh {
    let mesh = this.meshes.get(kind.id);
    if (mesh) return mesh;
    const geometry = kind.look === 'rock' ? this.rock
      : kind.strand ? this.strand
      : kind.look === 'sheet' ? this.sheet : this.ball;
    mesh = new THREE.InstancedMesh(geometry, this.materialFor(kind), POOL_SIZE);
    mesh.count = 0;
    mesh.frustumCulled = false; // instances fly far from the origin
    this.meshes.set(kind.id, mesh);
    this.root.add(mesh);
    return mesh;
  }
}
