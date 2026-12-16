// Mud puddles in the world (docs/characters/george-pig.md §13): one instanced disc mesh for all
// of them, lying on each patch's normal, plus pooled bubbles that swell and pop. Read-only.
import * as THREE from 'three';
import { PATCH_POOL, type SurfacePatches } from '../../../world/SurfacePatches';
import type { PuddleTuning } from '../mud/tuning';

const BUBBLES = 2;
const SPREAD_TIME = 0.15;
const SHRINK_TIME = 0.4;
const _matrix = new THREE.Matrix4();
const _pos = new THREE.Vector3();
const _quat = new THREE.Quaternion();
const _scale = new THREE.Vector3();
const _t1 = new THREE.Vector3();
const _t2 = new THREE.Vector3();
const FORWARD = new THREE.Vector3(0, 0, 1);
const UP = new THREE.Vector3(0, 1, 0);
const RIGHT = new THREE.Vector3(1, 0, 0);

/** A repeatable 0..1 from two numbers. */
const hash = (a: number, b: number): number => {
  const x = Math.sin(a * 12.9898 + b * 78.233) * 43758.5453;
  return x - Math.floor(x);
};

export class PuddleView {
  readonly root = new THREE.Group();
  private readonly discs = new THREE.InstancedMesh(
    new THREE.CircleGeometry(1, 11),
    new THREE.MeshStandardMaterial({
      color: 0x4a2f1a, roughness: 0.25, polygonOffset: true, polygonOffsetFactor: -2,
      polygonOffsetUnits: -2, side: THREE.DoubleSide,
    }),
    PATCH_POOL,
  );
  private readonly bubbles = new THREE.InstancedMesh(
    new THREE.SphereGeometry(1, 8, 6),
    new THREE.MeshStandardMaterial({ color: 0x7a5230, roughness: 0.2 }),
    PATCH_POOL * BUBBLES,
  );

  constructor(
    private readonly patches: SurfacePatches,
    private readonly kindId: string,
    private readonly tuning: PuddleTuning,
  ) {
    for (const mesh of [this.discs, this.bubbles]) {
      mesh.frustumCulled = false;
      mesh.count = 0;
      this.root.add(mesh);
    }
  }

  update(): void {
    const t = this.tuning;
    let discs = 0;
    let bubbles = 0;
    for (const p of this.patches.all) {
      if (!p.alive || p.spent || p.kind.id !== this.kindId) continue;
      const left = p.kind.lifetime - p.age;
      const spread = Math.min(1, p.age / SPREAD_TIME);
      const grow = 1 - (1 - spread) * (1 - spread);
      const shrink = left < SHRINK_TIME ? Math.max(0, left / SHRINK_TIME) : 1;
      const radius = this.patches.radiusOf(p) * grow * shrink;
      _quat.setFromUnitVectors(FORWARD, p.normal);
      this.discs.setMatrixAt(discs++, _matrix.compose(p.position, _quat, _scale.set(radius, radius, 1)));

      _t1.crossVectors(p.normal, Math.abs(p.normal.y) < 0.9 ? UP : RIGHT).normalize();
      _t2.crossVectors(p.normal, _t1);
      for (let k = 0; k < BUBBLES; k++) {
        const clock = p.age * t.puddleBubbleRate + hash(p.serial, k);
        const phase = clock - Math.floor(clock);
        const cycle = Math.floor(clock);
        const angle = hash(p.serial * 7 + cycle, k + 3) * Math.PI * 2;
        const reach = Math.sqrt(hash(p.serial * 3 + cycle, k + 9)) * 0.7 * radius;
        const size = 0.09 * Math.sin(Math.PI * phase) * (phase > 0.9 ? 0.4 : 1) * shrink;
        _pos.copy(p.position)
          .addScaledVector(_t1, Math.cos(angle) * reach)
          .addScaledVector(_t2, Math.sin(angle) * reach)
          .addScaledVector(p.normal, 0.01);
        _quat.identity();
        this.bubbles.setMatrixAt(bubbles++, _matrix.compose(_pos, _quat, _scale.set(size, size * 0.7, size)));
      }
    }
    this.discs.count = discs;
    this.bubbles.count = bubbles;
    this.discs.instanceMatrix.needsUpdate = true;
    this.bubbles.instanceMatrix.needsUpdate = true;
  }

  dispose(): void {
    this.root.removeFromParent();
    for (const mesh of [this.discs, this.bubbles]) {
      mesh.geometry.dispose();
      (mesh.material as THREE.Material).dispose();
      mesh.dispose();
    }
  }
}
