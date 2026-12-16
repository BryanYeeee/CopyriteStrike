// The oink's sound waves (docs/characters/george-pig.md §7): three translucent rings racing
// along the aimed direction, and a spray of jagged shriek bolts through the cone. Pooled, unlit,
// render only.
import * as THREE from 'three';

const BLASTS = 3;
const RINGS = 3;
const LIFE = 0.4;
const BOLTS = 14;
const SEGMENTS = 4;
const _perp = new THREE.Vector3();
const _ray = new THREE.Vector3();
const _tilt = new THREE.Vector3();
const _side = new THREE.Vector3();
const UP = new THREE.Vector3(0, 1, 0);
const hash = (a: number, b: number): number => {
  const x = Math.sin(a * 12.9898 + b * 78.233) * 43758.5453;
  return x - Math.floor(x);
};
const _matrix = new THREE.Matrix4();
const _pos = new THREE.Vector3();
const _quat = new THREE.Quaternion();
const _scale = new THREE.Vector3();
const FORWARD = new THREE.Vector3(0, 0, 1);

interface Blast {
  age: number;
  range: number;
  scale: number;
  seed: number;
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
  /** Thin boxes along +Z: each bolt is a zigzag of a few of them. */
  private readonly bolts = new THREE.InstancedMesh(
    new THREE.BoxGeometry(1, 1, 1),
    new THREE.MeshBasicMaterial({ color: 0xfff7d6, transparent: true, opacity: 0.9, depthWrite: false }),
    BLASTS * BOLTS * SEGMENTS,
  );
  private serial = 0;
  private readonly blasts: Blast[] = Array.from({ length: BLASTS }, () => ({
    age: Infinity, range: 1, scale: 1, seed: 0, origin: new THREE.Vector3(), dir: new THREE.Vector3(0, 0, -1),
  }));
  private cursor = 0;

  constructor() {
    this.mesh.frustumCulled = false;
    this.mesh.count = 0;
    this.root.add(this.mesh);
    this.bolts.frustumCulled = false;
    this.bolts.count = 0;
    this.root.add(this.bolts);
  }

  fire(origin: THREE.Vector3, dir: THREE.Vector3, range: number, scale: number): void {
    const b = this.blasts[this.cursor]!;
    this.cursor = (this.cursor + 1) % BLASTS;
    b.age = 0;
    b.seed = ++this.serial;
    b.range = range;
    b.scale = scale;
    b.origin.copy(origin);
    b.dir.copy(dir);
  }

  update(frameDt: number): void {
    let count = 0;
    let bolts = 0;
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
      bolts = this.drawBolts(b, bolts);
    }
    this.bolts.count = bolts;
    this.bolts.instanceMatrix.needsUpdate = true;
    this.mesh.count = count;
    this.mesh.instanceMatrix.needsUpdate = true;
  }

  /** Jagged bolts: each races out along its own ray in the cone, zigzagging as it goes. */
  private drawBolts(b: Blast, start: number): number {
    let n = start;
    const life = b.age / LIFE;
    const fade = 1 - life * life;
    _perp.crossVectors(b.dir, UP);
    if (_perp.lengthSq() < 1e-4) _perp.set(1, 0, 0);
    _perp.normalize();
    const side = _side.crossVectors(b.dir, _perp);
    const length = b.range * 0.2;
    for (let i = 0; i < BOLTS; i++) {
      const spread = (hash(b.seed, i) * 2 - 1) * 0.62;
      const around = hash(b.seed, i + 40) * Math.PI * 2;
      const reach = b.range * (0.55 + 0.45 * hash(b.seed, i + 80));
      _ray.copy(b.dir)
        .addScaledVector(_perp, Math.cos(around) * spread)
        .addScaledVector(side, Math.sin(around) * spread)
        .normalize();
      const head = reach * Math.min(1, life * 1.6);
      for (let j = 0; j < SEGMENTS; j++) {
        const at = head - j * length * 0.5;
        if (at <= 0) continue;
        const sign = j % 2 === 0 ? 1 : -1;
        _tilt.copy(_ray).addScaledVector(_perp, sign * 0.55).normalize();
        _quat.setFromUnitVectors(FORWARD, _tilt);
        _pos.copy(b.origin).addScaledVector(_ray, at);
        const thick = 0.07 * b.scale * fade;
        this.bolts.setMatrixAt(n++, _matrix.compose(_pos, _quat, _scale.set(thick, thick, length * 0.55 * fade + 0.01)));
      }
    }
    return n;
  }

  dispose(): void {
    this.root.removeFromParent();
    this.mesh.geometry.dispose();
    (this.mesh.material as THREE.Material).dispose();
    this.mesh.dispose();
    this.bolts.geometry.dispose();
    (this.bolts.material as THREE.Material).dispose();
    this.bolts.dispose();
  }
}
