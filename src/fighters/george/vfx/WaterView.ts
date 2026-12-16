// Water patches in the world (docs/characters/george-pig.md §13): shallow glossy discs with a
// ripple ring about once a second. One instanced mesh each. Read-only.
import * as THREE from 'three';
import { PATCH_POOL, type SurfacePatches } from '../../../world/SurfacePatches';

const SPREAD_TIME = 0.2;
const SHRINK_TIME = 0.5;
const RIPPLE_RATE = 1;
const _matrix = new THREE.Matrix4();
const _quat = new THREE.Quaternion();
const _scale = new THREE.Vector3();
const FORWARD = new THREE.Vector3(0, 0, 1);

export class WaterView {
  readonly root = new THREE.Group();
  private readonly discs = new THREE.InstancedMesh(
    new THREE.CircleGeometry(1, 20),
    new THREE.MeshStandardMaterial({
      color: 0x3ec6ff, roughness: 0.08, metalness: 0.1, transparent: true, opacity: 0.8,
      polygonOffset: true, polygonOffsetFactor: -2, polygonOffsetUnits: -2, side: THREE.DoubleSide,
    }),
    PATCH_POOL,
  );
  private readonly ripples = new THREE.InstancedMesh(
    new THREE.RingGeometry(0.85, 1, 24),
    new THREE.MeshBasicMaterial({
      color: 0xdff6ff, transparent: true, opacity: 0.6, depthWrite: false, side: THREE.DoubleSide,
      polygonOffset: true, polygonOffsetFactor: -3, polygonOffsetUnits: -3,
    }),
    PATCH_POOL,
  );

  constructor(private readonly patches: SurfacePatches, private readonly kindId: string) {
    for (const mesh of [this.discs, this.ripples]) {
      mesh.frustumCulled = false;
      mesh.count = 0;
      this.root.add(mesh);
    }
  }

  update(): void {
    let n = 0;
    for (const p of this.patches.all) {
      if (!p.alive || p.spent || p.kind.id !== this.kindId) continue;
      const left = p.kind.lifetime - p.age;
      const spread = Math.min(1, p.age / SPREAD_TIME);
      const shrink = left < SHRINK_TIME ? Math.max(0, left / SHRINK_TIME) : 1;
      const radius = this.patches.radiusOf(p) * (1 - (1 - spread) * (1 - spread)) * shrink;
      _quat.setFromUnitVectors(FORWARD, p.normal);
      this.discs.setMatrixAt(n, _matrix.compose(p.position, _quat, _scale.set(radius, radius, 1)));
      const clock = p.age * RIPPLE_RATE + p.serial * 0.37;
      const ripple = radius * (0.3 + 0.7 * (clock - Math.floor(clock)));
      this.ripples.setMatrixAt(n, _matrix.compose(p.position, _quat, _scale.set(ripple, ripple, 1)));
      n++;
    }
    this.discs.count = this.ripples.count = n;
    this.discs.instanceMatrix.needsUpdate = true;
    this.ripples.instanceMatrix.needsUpdate = true;
  }

  dispose(): void {
    this.root.removeFromParent();
    for (const mesh of [this.discs, this.ripples]) {
      mesh.geometry.dispose();
      (mesh.material as THREE.Material).dispose();
      mesh.dispose();
    }
  }
}
