// The flask's burst (docs/j-christ-kit.md §7): an expanding ring and flying droplets, pooled.
// Holy water is quick, bright and cyan; wine is slower, heavier and dark. Render only.
import * as THREE from 'three';
import type { FlaskTuning } from '../flask/tuning';

const BURSTS = 4;
const DROPLETS = 14;
const GRAVITY = 14;
const GOLDEN = Math.PI * (3 - Math.sqrt(5));

interface Look {
  color: number;
  duration: number;
  /** Droplet speed as a multiple of the radius per second. */
  spread: number;
  size: number;
}
const LOOKS: Record<'holy' | 'wine', Look> = {
  holy: { color: 0xbff2ff, duration: 0.45, spread: 3.2, size: 0.09 },
  wine: { color: 0x5a0c1c, duration: 0.8, spread: 2.0, size: 0.17 },
};

interface Burst {
  age: number;
  duration: number;
  radius: number;
  spread: number;
  size: number;
  readonly origin: THREE.Vector3;
}

const _matrix = new THREE.Matrix4();
const _pos = new THREE.Vector3();
const _scale = new THREE.Vector3();
const _color = new THREE.Color();
const IDENTITY = new THREE.Quaternion();

export class Splash {
  readonly root = new THREE.Group();
  private readonly bursts: Burst[] = Array.from({ length: BURSTS }, () => ({
    age: Infinity, duration: 1, radius: 1, spread: 1, size: 0.1, origin: new THREE.Vector3(),
  }));
  private readonly rings: THREE.Mesh<THREE.RingGeometry, THREE.MeshBasicMaterial>[];
  private readonly drops = new THREE.InstancedMesh(
    new THREE.SphereGeometry(1, 6, 5), new THREE.MeshBasicMaterial({ color: 0xffffff }),
    BURSTS * DROPLETS,
  );
  private readonly colors: THREE.Color[] = Array.from({ length: BURSTS }, () => new THREE.Color());
  private cursor = 0;

  constructor(private readonly holy: FlaskTuning, private readonly wine: FlaskTuning) {
    this.rings = this.bursts.map(() => {
      const ring = new THREE.Mesh(
        new THREE.RingGeometry(0.82, 1, 40).rotateX(-Math.PI / 2),
        new THREE.MeshBasicMaterial({
          transparent: true, depthWrite: false, side: THREE.DoubleSide,
          blending: THREE.AdditiveBlending,
        }),
      );
      ring.visible = false;
      this.root.add(ring);
      return ring;
    });
    this.drops.frustumCulled = false;
    this.drops.count = 0;
    this.root.add(this.drops);
  }

  burst(mode: 'holy' | 'wine', x: number, y: number, z: number): void {
    const i = this.cursor;
    this.cursor = (this.cursor + 1) % BURSTS;
    const look = LOOKS[mode];
    const b = this.bursts[i]!;
    b.age = 0;
    b.duration = look.duration;
    b.radius = (mode === 'holy' ? this.holy : this.wine).splashRadius;
    b.spread = look.spread;
    b.size = look.size;
    b.origin.set(x, y, z);
    this.colors[i]!.setHex(look.color);
    this.rings[i]!.material.color.setHex(look.color);
  }

  update(frameDt: number): void {
    let count = 0;
    this.bursts.forEach((b, bi) => {
      const ring = this.rings[bi]!;
      b.age += frameDt;
      if (b.age >= b.duration) {
        ring.visible = false;
        return;
      }
      const t = b.age / b.duration;
      ring.visible = true;
      ring.position.copy(b.origin);
      ring.scale.setScalar(Math.max(0.01, b.radius * (1 - (1 - t) * (1 - t))));
      ring.material.opacity = 0.9 * (1 - t);
      for (let i = 0; i < DROPLETS; i++) {
        const azimuth = i * GOLDEN;
        const up = 0.4 + 0.6 * (((i * 0.618) % 1));
        const speed = b.spread * b.radius * (0.5 + 0.5 * ((i * 0.381) % 1));
        _pos.set(
          b.origin.x + Math.cos(azimuth) * speed * b.age,
          b.origin.y + up * 5 * b.age - 0.5 * GRAVITY * b.age * b.age,
          b.origin.z + Math.sin(azimuth) * speed * b.age,
        );
        const size = b.size * (1 - t) * (0.7 + 0.5 * ((i * 0.7) % 1));
        this.drops.setMatrixAt(count, _matrix.compose(_pos, IDENTITY, _scale.setScalar(size)));
        this.drops.setColorAt(count, _color.copy(this.colors[bi]!));
        count++;
      }
    });
    this.drops.count = count;
    this.drops.visible = count > 0;
    this.drops.instanceMatrix.needsUpdate = true;
    if (this.drops.instanceColor) this.drops.instanceColor.needsUpdate = true;
  }

  dispose(): void {
    this.root.removeFromParent();
    for (const ring of this.rings) {
      ring.geometry.dispose();
      ring.material.dispose();
    }
    this.drops.geometry.dispose();
    this.drops.material.dispose();
    this.drops.dispose();
  }
}
