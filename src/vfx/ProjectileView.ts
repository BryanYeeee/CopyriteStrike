// Draws the pool: one instanced mesh per kind, interpolated and turned along its flight.
import * as THREE from 'three';
import { mergeGeometries } from 'three/addons/utils/BufferGeometryUtils.js';
import { POOL_SIZE, type ProjectileKind, type Projectiles } from '../combat/Projectiles';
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
  private readonly meshes = new Map<string, THREE.InstancedMesh>();
  private readonly ball = new THREE.SphereGeometry(1, 8, 6);
  private readonly strand = strandGeometry();
  private readonly rock = new THREE.IcosahedronGeometry(1, 0);
  private readonly burst = new THREE.TorusGeometry(0.72, 0.13, 6, 15);
  private readonly bolt = new THREE.TubeGeometry(new THREE.CatmullRomCurve3([
    new THREE.Vector3(0, 0, 0), new THREE.Vector3(0.04, 0.025, -0.21),
    new THREE.Vector3(-0.05, -0.04, -0.39), new THREE.Vector3(0.055, 0.04, -0.61),
    new THREE.Vector3(-0.04, 0, -0.8), new THREE.Vector3(0, 0, -1),
  ]), 12, 0.018, 4);
  private readonly lights = new THREE.InstancedMesh(
    new THREE.SphereGeometry(0.09, 8, 6), new THREE.MeshBasicMaterial({ color: PALETTE.accent }), 8,
  );
  private readonly material = new THREE.MeshBasicMaterial({ color: PALETTE.web });
  private readonly sheet = new THREE.PlaneGeometry(1.2, 1.6).rotateX(-Math.PI / 2); // lies flat, normal up
  private readonly tinted = new Map<number, THREE.MeshBasicMaterial>();

  constructor(private readonly projectiles: Projectiles, private readonly tuning: VfxTuning) {}

  update(alpha: number): void {
    if (this.lights.parent !== this.root) this.root.add(this.lights);
    this.lights.frustumCulled = false;
    this.lights.count = 0;
    for (const mesh of this.meshes.values()) mesh.count = 0;
    for (const p of this.projectiles.all) {
      if (!p.alive || p.kind.look === 'hidden') continue;
      const mesh = this.meshFor(p.kind);
      _position.lerpVectors(p.previous, p.position, alpha);
      const speed = p.velocity.length();
      if (speed > 0) _quat.setFromUnitVectors(Z_AXIS, _dir.copy(p.velocity).divideScalar(speed));
      if (p.kind.strand) {
        const width = this.tuning.webStrandWidth;
        // Never longer than it has flown, so it starts at the hand.
        _scale.set(width, width, Math.min(this.tuning.webStrandLength, speed * p.age));
      } else _scale.setScalar(p.kind.radius);
      if (p.kind.look === 'burst') _scale.multiplyScalar(1.7 + p.age);
      if (p.kind.look === 'rock') _quat.multiply(_spin.setFromAxisAngle(Y_AXIS, p.age * 7));
      if (p.kind.look === 'sheet') {
        // Spins flat, like a thrown card.
        _quat.multiply(_spin.setFromAxisAngle(Y_AXIS, p.age * SHEET_SPIN));
      }
      mesh.setMatrixAt(mesh.count++, _matrix.compose(_position, _quat, _scale));
      if (p.kind.blink && this.lights.count < 8 && Math.floor(p.age * BLINK_RATE) % 2 === 0) {
        _position.y += p.kind.radius;
        this.lights.setMatrixAt(this.lights.count++, _matrix.makeTranslation(_position));
      }
    }
    this.lights.instanceMatrix.needsUpdate = true;
    for (const mesh of this.meshes.values()) {
      mesh.visible = mesh.count > 0;
      mesh.instanceMatrix.needsUpdate = true;
    }
  }

  private materialFor(kind: ProjectileKind): THREE.Material {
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
    const geometry = kind.look === 'bolt' ? this.bolt : kind.look === 'rock' ? this.rock
      : kind.look === 'burst' ? this.burst : kind.strand ? this.strand
      : kind.look === 'sheet' ? this.sheet : this.ball;
    mesh = new THREE.InstancedMesh(geometry, this.materialFor(kind), POOL_SIZE);
    mesh.count = 0;
    mesh.frustumCulled = false; // instances fly far from the origin
    this.meshes.set(kind.id, mesh);
    this.root.add(mesh);
    return mesh;
  }
}
