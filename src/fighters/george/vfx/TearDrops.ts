// Cry's tear fountain (docs/characters/george-pig.md §8): pooled droplets that arc from his eyes
// and land as each patch appears. Render only.
import * as THREE from 'three';

const MAX = 200;
const _matrix = new THREE.Matrix4();
const _pos = new THREE.Vector3();
const _quat = new THREE.Quaternion();
const _scale = new THREE.Vector3();
const GRAVITY = 14;

export class TearDrops {
  readonly root = new THREE.Group();
  private readonly mesh = new THREE.InstancedMesh(
    new THREE.SphereGeometry(0.07, 6, 5),
    new THREE.MeshBasicMaterial({ color: 0x8fe3ff }),
    MAX,
  );
  private readonly from = Array.from({ length: MAX }, () => new THREE.Vector3());
  private readonly to = Array.from({ length: MAX }, () => new THREE.Vector3());
  private readonly age = new Float32Array(MAX).fill(Infinity);
  private readonly life = new Float32Array(MAX).fill(1);
  private cursor = 0;

  constructor() {
    this.mesh.frustumCulled = false;
    this.mesh.count = 0;
    this.root.add(this.mesh);
  }

  /** A droplet that leaves `from` now and lands on `to` after `time` seconds. */
  launch(from: THREE.Vector3, to: THREE.Vector3, time: number, delay = 0): void {
    const i = this.cursor;
    this.cursor = (this.cursor + 1) % MAX;
    this.from[i]!.copy(from);
    this.to[i]!.copy(to);
    this.age[i] = -delay;
    this.life[i] = Math.max(0.05, time);
  }

  update(frameDt: number): void {
    let n = 0;
    for (let i = 0; i < MAX; i++) {
      if (this.age[i]! >= this.life[i]!) continue;
      this.age[i] += frameDt;
      const t = this.age[i]!;
      if (t < 0 || t >= this.life[i]!) continue;
      const life = this.life[i]!;
      const k = t / life;
      _pos.lerpVectors(this.from[i]!, this.to[i]!, k);
      // A parabola through both ends, peaking mid-flight.
      _pos.y += 0.5 * GRAVITY * t * (life - t) * 0.5;
      this.mesh.setMatrixAt(n++, _matrix.compose(_pos, _quat, _scale.setScalar(1)));
    }
    this.mesh.count = n;
    this.mesh.instanceMatrix.needsUpdate = true;
  }

  dispose(): void {
    this.root.removeFromParent();
    this.mesh.geometry.dispose();
    (this.mesh.material as THREE.Material).dispose();
    this.mesh.dispose();
  }
}
