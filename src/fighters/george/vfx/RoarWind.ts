// The roar's wind (docs/characters/george-pig.md §11.5): big streaks racing down the cone from
// his mouth, with sound-wave rings sailing out ahead of them, while he roars. Render only.
// `size` is the mouth's size in metres; everything scales with it.
import * as THREE from 'three';

const STREAKS = 90;
const RINGS = 10;
const LIFE = 0.9;
const RING_LIFE = 0.8;
const RING_EVERY = 0.11;
const _matrix = new THREE.Matrix4();
const _pos = new THREE.Vector3();
const _quat = new THREE.Quaternion();
const _scale = new THREE.Vector3();
const FORWARD = new THREE.Vector3(0, 0, -1);
const BACK = new THREE.Vector3(0, 0, 1);
const hash = (a: number, b: number): number => {
  const x = Math.sin(a * 12.9898 + b * 78.233) * 43758.5453;
  return x - Math.floor(x);
};

export class RoarWind {
  readonly root = new THREE.Group();
  private readonly mesh = new THREE.InstancedMesh(
    new THREE.BoxGeometry(1, 1, 1),
    new THREE.MeshBasicMaterial({ color: 0xf2fbff, transparent: true, opacity: 0.7, depthWrite: false }),
    STREAKS,
  );
  private readonly rings = new THREE.InstancedMesh(
    new THREE.RingGeometry(0.82, 1, 32),
    new THREE.MeshBasicMaterial({
      color: 0xffffff, transparent: true, opacity: 0.55, side: THREE.DoubleSide, depthWrite: false,
    }),
    RINGS,
  );
  private readonly age = new Float32Array(STREAKS).fill(Infinity);
  private readonly from = Array.from({ length: STREAKS }, () => new THREE.Vector3());
  private readonly dir = Array.from({ length: STREAKS }, () => new THREE.Vector3());
  private readonly ringAge = new Float32Array(RINGS).fill(Infinity);
  private readonly ringFrom = Array.from({ length: RINGS }, () => new THREE.Vector3());
  private readonly ringDir = Array.from({ length: RINGS }, () => new THREE.Vector3(0, 0, -1));
  private cursor = 0;
  private ringCursor = 0;
  private spawnLeft = 0;
  private ringLeft = 0;
  private serial = 0;

  constructor() {
    for (const m of [this.mesh, this.rings]) {
      m.frustumCulled = false;
      m.count = 0;
      this.root.add(m);
    }
  }

  /** While roaring: streaks spread over the cone around `dir`, and a ring every beat. */
  emit(frameDt: number, mouth: THREE.Vector3, dir: THREE.Vector3, halfAngle: number, size: number): void {
    this.spawnLeft += frameDt * 120;
    while (this.spawnLeft >= 1) {
      this.spawnLeft -= 1;
      const i = this.cursor;
      this.cursor = (this.cursor + 1) % STREAKS;
      const n = ++this.serial;
      this.age[i] = 0;
      // A point inside the cone, deterministic.
      const spread = Math.tan(halfAngle) * 0.9;
      this.dir[i]!.copy(dir).add(_pos.set(
        (hash(n, 1) - 0.5) * 2 * spread, (hash(n, 2) - 0.5) * spread, (hash(n, 3) - 0.5) * 2 * spread,
      )).normalize();
      this.from[i]!.copy(mouth).addScaledVector(this.dir[i]!, size * 0.5);
    }
    this.ringLeft -= frameDt;
    if (this.ringLeft <= 0) {
      this.ringLeft = RING_EVERY;
      const r = this.ringCursor;
      this.ringCursor = (this.ringCursor + 1) % RINGS;
      this.ringAge[r] = 0;
      this.ringFrom[r]!.copy(mouth).addScaledVector(dir, size * 0.5);
      this.ringDir[r]!.copy(dir);
    }
  }

  update(frameDt: number, size: number): void {
    const speed = size * 34;
    let n = 0;
    for (let i = 0; i < STREAKS; i++) {
      if (this.age[i]! >= LIFE) continue;
      this.age[i] += frameDt;
      if (this.age[i]! >= LIFE) continue;
      const t = this.age[i]!;
      const fade = Math.sin(Math.PI * (t / LIFE));
      _pos.copy(this.from[i]!).addScaledVector(this.dir[i]!, speed * t);
      _quat.setFromUnitVectors(FORWARD, this.dir[i]!);
      const thick = size * 0.28 * (0.4 + 0.6 * fade);
      this.mesh.setMatrixAt(n++, _matrix.compose(_pos, _quat, _scale.set(thick, thick, Math.max(0.01, size * 7 * fade))));
    }
    this.mesh.count = n;
    this.mesh.instanceMatrix.needsUpdate = true;

    let r = 0;
    for (let i = 0; i < RINGS; i++) {
      if (this.ringAge[i]! >= RING_LIFE) continue;
      this.ringAge[i] += frameDt;
      if (this.ringAge[i]! >= RING_LIFE) continue;
      const k = this.ringAge[i]! / RING_LIFE;
      _pos.copy(this.ringFrom[i]!).addScaledVector(this.ringDir[i]!, speed * 0.9 * this.ringAge[i]!);
      _quat.setFromUnitVectors(BACK, this.ringDir[i]!);
      const radius = size * (1.2 + 5 * k);
      this.rings.setMatrixAt(r++, _matrix.compose(_pos, _quat, _scale.set(radius, radius, 1)));
    }
    this.rings.count = r;
    this.rings.instanceMatrix.needsUpdate = true;
  }

  dispose(): void {
    this.root.removeFromParent();
    for (const m of [this.mesh, this.rings]) {
      m.geometry.dispose();
      (m.material as THREE.Material).dispose();
      m.dispose();
    }
  }
}
