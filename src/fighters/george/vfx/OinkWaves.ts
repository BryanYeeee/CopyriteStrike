// The oink's sound waves (docs/characters/george-pig.md §7): three translucent rings racing
// along the aimed direction. Pooled, unlit, render only.
import * as THREE from 'three';

const BLASTS = 3;
const RINGS = 3;
const LIFE = 0.4;
const _matrix = new THREE.Matrix4();
const _pos = new THREE.Vector3();
const _quat = new THREE.Quaternion();
const _scale = new THREE.Vector3();
const FORWARD = new THREE.Vector3(0, 0, 1);

interface Blast {
  age: number;
  range: number;
  scale: number;
  readonly origin: THREE.Vector3;
  readonly dir: THREE.Vector3;
}

export class OinkWaves {
  readonly root = new THREE.Group();
  private readonly mesh = new THREE.InstancedMesh(
    new THREE.RingGeometry(0.75, 1, 24),
    new THREE.MeshBasicMaterial({
      color: 0xfff1c4, transparent: true, opacity: 0.55, side: THREE.DoubleSide, depthWrite: false,
    }),
    BLASTS * RINGS,
  );
  private readonly blasts: Blast[] = Array.from({ length: BLASTS }, () => ({
    age: Infinity, range: 1, scale: 1, origin: new THREE.Vector3(), dir: new THREE.Vector3(0, 0, -1),
  }));
  private cursor = 0;

  constructor() {
    this.mesh.frustumCulled = false;
    this.mesh.count = 0;
    this.root.add(this.mesh);
  }

  fire(origin: THREE.Vector3, dir: THREE.Vector3, range: number, scale: number): void {
    const b = this.blasts[this.cursor]!;
    this.cursor = (this.cursor + 1) % BLASTS;
    b.age = 0;
    b.range = range;
    b.scale = scale;
    b.origin.copy(origin);
    b.dir.copy(dir);
  }

  update(frameDt: number): void {
    let count = 0;
    for (const b of this.blasts) {
      if (b.age >= LIFE) continue;
      b.age += frameDt;
      if (b.age >= LIFE) continue;
      _quat.setFromUnitVectors(FORWARD, b.dir);
      for (let i = 0; i < RINGS; i++) {
        const t = b.age / LIFE - i * 0.12;
        if (t <= 0 || t >= 1) continue;
        _pos.copy(b.origin).addScaledVector(b.dir, b.range * t);
        const size = (0.4 + 1.8 * t) * b.scale;
        this.mesh.setMatrixAt(count++, _matrix.compose(_pos, _quat, _scale.set(size, size, 1)));
      }
    }
    this.mesh.count = count;
    this.mesh.instanceMatrix.needsUpdate = true;
  }

  dispose(): void {
    this.root.removeFromParent();
    this.mesh.geometry.dispose();
    (this.mesh.material as THREE.Material).dispose();
    this.mesh.dispose();
  }
}
