// Draws the pool: one instanced mesh per kind, interpolated and stretched along its flight.
import * as THREE from 'three';
import { POOL_SIZE, type Projectiles } from '../combat/Projectiles';
import { PALETTE } from '../render/atmosphere';
import type { VfxTuning } from './tuning';

const Z_AXIS = new THREE.Vector3(0, 0, 1);
const _position = new THREE.Vector3();
const _scale = new THREE.Vector3();
const _dir = new THREE.Vector3();
const _quat = new THREE.Quaternion();
const _matrix = new THREE.Matrix4();

export class ProjectileView {
  readonly root = new THREE.Group();
  private readonly meshes = new Map<string, THREE.InstancedMesh>();
  private readonly geometry = new THREE.SphereGeometry(1, 8, 6);
  private readonly material = new THREE.MeshBasicMaterial({ color: PALETTE.web });

  constructor(private readonly projectiles: Projectiles, private readonly tuning: VfxTuning) {}

  update(alpha: number): void {
    for (const mesh of this.meshes.values()) mesh.count = 0;
    for (const p of this.projectiles.all) {
      if (!p.alive) continue;
      const mesh = this.meshFor(p.kind.id);
      _position.lerpVectors(p.previous, p.position, alpha);
      const speed = p.velocity.length();
      if (speed > 0) _quat.setFromUnitVectors(Z_AXIS, _dir.copy(p.velocity).divideScalar(speed));
      const width = p.kind.radius * 0.7;
      _scale.set(width, width, Math.max(width, (speed * this.tuning.webStretch) / 2));
      mesh.setMatrixAt(mesh.count++, _matrix.compose(_position, _quat, _scale));
    }
    for (const mesh of this.meshes.values()) {
      mesh.visible = mesh.count > 0;
      mesh.instanceMatrix.needsUpdate = true;
    }
  }

  private meshFor(kind: string): THREE.InstancedMesh {
    let mesh = this.meshes.get(kind);
    if (mesh) return mesh;
    mesh = new THREE.InstancedMesh(this.geometry, this.material, POOL_SIZE);
    mesh.count = 0;
    mesh.frustumCulled = false; // instances fly far from the origin
    this.meshes.set(kind, mesh);
    this.root.add(mesh);
    return mesh;
  }
}
