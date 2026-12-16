// The roar's wind (docs/characters/george-pig.md §11.5): pooled streaks that race down the cone
// from his mouth while he roars. Render only.
import * as THREE from 'three';

const STREAKS = 36;
const LIFE = 0.7;
const SPEED = 24;
const _matrix = new THREE.Matrix4();
const _pos = new THREE.Vector3();
const _quat = new THREE.Quaternion();
const _scale = new THREE.Vector3();
const FORWARD = new THREE.Vector3(0, 0, -1);
const hash = (a: number, b: number): number => {
  const x = Math.sin(a * 12.9898 + b * 78.233) * 43758.5453;
  return x - Math.floor(x);
};

export class RoarWind {
  readonly root = new THREE.Group();
  private readonly mesh = new THREE.InstancedMesh(
    new THREE.BoxGeometry(0.04, 0.04, 1),
    new THREE.MeshBasicMaterial({ color: 0xe9f6ff, transparent: true, opacity: 0.6, depthWrite: false }),
    STREAKS,
  );
  private readonly age = new Float32Array(STREAKS).fill(Infinity);
  private readonly from = Array.from({ length: STREAKS }, () => new THREE.Vector3());
  private readonly dir = Array.from({ length: STREAKS }, () => new THREE.Vector3());
  private cursor = 0;
  private spawnLeft = 0;
  private serial = 0;

  constructor() {
    this.mesh.frustumCulled = false;
    this.mesh.count = 0;
    this.root.add(this.mesh);
  }

  /** While roaring: a few new streaks per second spread over the cone around `dir`. */
  emit(frameDt: number, mouth: THREE.Vector3, dir: THREE.Vector3, halfAngle: number, size: number): void {
    this.spawnLeft += frameDt * 50;
    while (this.spawnLeft >= 1) {
      this.spawnLeft -= 1;
      const i = this.cursor;
      this.cursor = (this.cursor + 1) % STREAKS;
      const n = ++this.serial;
      this.age[i] = 0;
      this.from[i]!.copy(mouth);
      // A point inside the cone, deterministic.
      const spread = Math.tan(halfAngle) * 0.8;
      this.dir[i]!.copy(dir).add(_pos.set(
        (hash(n, 1) - 0.5) * 2 * spread, (hash(n, 2) - 0.5) * spread, (hash(n, 3) - 0.5) * 2 * spread,
      )).normalize();
      this.from[i]!.addScaledVector(this.dir[i]!, size * 0.5);
    }
  }

  update(frameDt: number, size: number): void {
    let n = 0;
    for (let i = 0; i < STREAKS; i++) {
      if (this.age[i]! >= LIFE) continue;
      this.age[i] += frameDt;
      if (this.age[i]! >= LIFE) continue;
      const t = this.age[i]!;
      _pos.copy(this.from[i]!).addScaledVector(this.dir[i]!, SPEED * t);
      _quat.setFromUnitVectors(FORWARD, this.dir[i]!);
      const length = size * 1.2 * Math.sin(Math.PI * (t / LIFE));
      this.mesh.setMatrixAt(n++, _matrix.compose(_pos, _quat, _scale.set(size, size, Math.max(0.01, length))));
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
