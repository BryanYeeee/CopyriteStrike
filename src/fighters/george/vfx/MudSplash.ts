// The splash when he lands in a puddle (docs/characters/george-pig.md §13): a crown of mud blobs
// flung up and out, ballistic in the view, and a brown ring racing out to the radius. Pooled.
import * as THREE from 'three';

const BURSTS = 4;
const BLOBS = 26;
const LIFE = 1.1;
const RING_TIME = 0.3;
const GRAVITY = 22;
const _matrix = new THREE.Matrix4();
const _pos = new THREE.Vector3();
const _quat = new THREE.Quaternion();
const _scale = new THREE.Vector3();
const FLAT = new THREE.Quaternion().setFromAxisAngle(new THREE.Vector3(1, 0, 0), -Math.PI / 2);

const hash = (a: number, b: number): number => {
  const x = Math.sin(a * 12.9898 + b * 78.233) * 43758.5453;
  return x - Math.floor(x);
};

interface Burst {
  age: number;
  radius: number;
  seed: number;
  readonly origin: THREE.Vector3;
}

export class MudSplash {
  readonly root = new THREE.Group();
  private readonly blobs = new THREE.InstancedMesh(
    new THREE.SphereGeometry(1, 7, 5), new THREE.MeshStandardMaterial({ color: 0x5a3a20, roughness: 0.3 }),
    BURSTS * BLOBS,
  );
  private readonly rings = new THREE.InstancedMesh(
    new THREE.RingGeometry(0.8, 1, 20),
    new THREE.MeshBasicMaterial({ color: 0x6b4423, transparent: true, opacity: 0.6, side: THREE.DoubleSide }),
    BURSTS,
  );
  private readonly bursts: Burst[] = Array.from({ length: BURSTS }, () => ({
    age: Infinity, radius: 1, seed: 0, origin: new THREE.Vector3(),
  }));
  private cursor = 0;
  private count = 0;

  constructor() {
    for (const mesh of [this.blobs, this.rings]) {
      mesh.frustumCulled = false;
      mesh.count = 0;
      this.root.add(mesh);
    }
  }

  burst(x: number, y: number, z: number, radius: number): void {
    const b = this.bursts[this.cursor]!;
    this.cursor = (this.cursor + 1) % BURSTS;
    b.age = 0;
    b.radius = radius;
    b.seed = this.count++;
    b.origin.set(x, y, z);
  }

  update(frameDt: number): void {
    let blobs = 0;
    let rings = 0;
    for (const b of this.bursts) {
      if (b.age >= LIFE) continue;
      b.age += frameDt;
      if (b.age >= LIFE) continue;
      const life = b.age / LIFE;
      for (let i = 0; i < BLOBS; i++) {
        const angle = (i / BLOBS) * Math.PI * 2 + hash(b.seed, i) * 0.5;
        const out = b.radius * (0.3 + 0.7 * hash(i, 1)) * 1.6;
        const up = 10 + 10 * hash(i, 2);
        const y = Math.max(0, up * b.age - 0.5 * GRAVITY * b.age * b.age);
        _pos.set(
          b.origin.x + Math.cos(angle) * out * Math.min(1, b.age / 0.5),
          b.origin.y + 0.1 + y,
          b.origin.z + Math.sin(angle) * out * Math.min(1, b.age / 0.35),
        );
        const size = 0.5 * (0.5 + 0.8 * hash(i, 3)) * (1 - life * life) * Math.min(1.5, 0.4 + b.radius / 10);
        _quat.identity();
        this.blobs.setMatrixAt(blobs++, _matrix.compose(_pos, _quat, _scale.setScalar(size)));
      }
      const ring = b.radius * 1.5 * Math.min(1, b.age / RING_TIME) * (1 - life * 0.3);
      _pos.set(b.origin.x, b.origin.y + 0.05, b.origin.z);
      this.rings.setMatrixAt(rings++, _matrix.compose(_pos, FLAT, _scale.set(ring, ring, 1)));
    }
    this.blobs.count = blobs;
    this.rings.count = rings;
    this.blobs.instanceMatrix.needsUpdate = true;
    this.rings.instanceMatrix.needsUpdate = true;
  }

  dispose(): void {
    this.root.removeFromParent();
    for (const mesh of [this.blobs, this.rings]) {
      mesh.geometry.dispose();
      (mesh.material as THREE.Material).dispose();
      mesh.dispose();
    }
  }
}
