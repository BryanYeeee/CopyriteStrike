// The flask's burst (docs/characters/j-christ.md §5.1). On the ground: a puddle spreads, and a
// quick spray of water shoots up from all over it, then falls back in. In the air (it caught an
// enemy, or hit a wall well above the floor): no puddle, just a splash of droplets in every
// direction. Holy water is white-cyan and quick; wine is dark, thick and slow. Pooled. Render only.
import * as THREE from 'three';
import type { FlaskTuning } from '../flask/tuning';

/** Bursts alive at once: holding RMB throws a flask every 0.2 s, and each burst lives about 2 s. */
const BURSTS = 12;
const DROPLETS = 40;
const GRAVITY = 14;
const GOLDEN = Math.PI * (3 - Math.sqrt(5));

interface Look {
  color: number;
  /** Droplet size, and the splash's outward speed as a share of the radius per second. */
  size: number;
  out: number;
  additive: boolean;
}
const LOOKS: Record<'holy' | 'wine', Look> = {
  holy: { color: 0xbff2ff, size: 0.08, out: 1.6, additive: true },
  wine: { color: 0x5a0c1c, size: 0.15, out: 1.0, additive: false },
};

interface Burst {
  age: number;
  life: number;
  radius: number;
  height: number;
  spray: number;
  puddle: number;
  air: boolean;
  look: Look;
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
    age: Infinity, life: 1, radius: 1, height: 1, spray: 1, puddle: 1, air: false, look: LOOKS.holy,
    origin: new THREE.Vector3(),
  }));
  private readonly puddles: THREE.Mesh<THREE.CircleGeometry, THREE.MeshBasicMaterial>[];
  private readonly drops = new THREE.InstancedMesh(
    new THREE.SphereGeometry(1, 6, 5), new THREE.MeshBasicMaterial({ color: 0xffffff }),
    BURSTS * DROPLETS,
  );
  private cursor = 0;

  constructor(private readonly holy: FlaskTuning, private readonly wine: FlaskTuning) {
    this.puddles = this.bursts.map(() => {
      const mesh = new THREE.Mesh(
        new THREE.CircleGeometry(1, 28).rotateX(-Math.PI / 2),
        new THREE.MeshBasicMaterial({ transparent: true, depthWrite: false, side: THREE.DoubleSide }),
      );
      mesh.visible = false;
      this.root.add(mesh);
      return mesh;
    });
    this.drops.frustumCulled = false;
    this.drops.count = 0;
    this.root.add(this.drops);
  }

  /** `air`: nothing under it to pool on, so a splash only. `y` is the floor when it isn't. */
  burst(mode: 'holy' | 'wine', x: number, y: number, z: number, air = false): void {
    const i = this.cursor;
    this.cursor = (this.cursor + 1) % BURSTS;
    const look = LOOKS[mode];
    const t = mode === 'holy' ? this.holy : this.wine;
    const b = this.bursts[i]!;
    b.age = 0;
    b.look = look;
    b.air = air;
    b.radius = t.splashRadius;
    b.height = t.fountainHeight;
    b.spray = t.fountainTime;
    b.puddle = t.puddleLife;
    const flight = 2 * Math.sqrt((2 * Math.max(b.height, 0.5)) / GRAVITY);
    b.life = air ? 0.9 : Math.max(t.puddleLife, t.fountainTime + flight + 0.1);
    b.origin.set(x, y, z);
    const puddle = this.puddles[i]!;
    puddle.material.color.setHex(look.color);
    puddle.material.blending = look.additive ? THREE.AdditiveBlending : THREE.NormalBlending;
  }

  update(frameDt: number): void {
    let count = 0;
    this.bursts.forEach((b, bi) => {
      const puddle = this.puddles[bi]!;
      b.age += frameDt;
      if (b.age >= b.life) {
        puddle.visible = false;
        return;
      }
      this.drawPuddle(b, puddle);
      count = b.air ? this.drawSplash(b, count) : this.drawSpray(b, count);
    });
    this.drops.count = count;
    this.drops.visible = count > 0;
    this.drops.instanceMatrix.needsUpdate = true;
    if (this.drops.instanceColor) this.drops.instanceColor.needsUpdate = true;
  }

  /** A disc that spreads to 0.6 of the radius, then fades over the puddle's life. */
  private drawPuddle(b: Burst, mesh: THREE.Mesh<THREE.CircleGeometry, THREE.MeshBasicMaterial>): void {
    mesh.visible = !b.air && b.age < b.puddle;
    if (!mesh.visible) return;
    const spread = 1 - (1 - Math.min(1, b.age / 0.2)) ** 2;
    mesh.position.set(b.origin.x, b.origin.y + 0.03, b.origin.z);
    mesh.scale.setScalar(Math.max(0.01, 0.6 * b.radius * spread));
    mesh.material.opacity = 0.7 * (1 - b.age / b.puddle) * (b.look.additive ? 0.8 : 1);
  }

  /**
   * A fountain: water leaves the whole puddle at once and arcs. The middle goes highest and
   * nearly straight up; toward the rim the jets are lower and lean outward, so the spray domes
   * over the puddle and falls around it.
   */
  private drawSpray(b: Burst, count: number): number {
    const reach = 0.6 * b.radius;
    for (let i = 0; i < DROPLETS; i++) {
      const age = b.age - (i / DROPLETS) * b.spray;
      if (age < 0) continue;
      const edge = Math.sqrt((i + 0.5) / DROPLETS); // 0 at the middle, 1 at the rim
      const luck = (i * 0.618) % 1;
      const rise = Math.sqrt(2 * GRAVITY * b.height * (0.55 + 0.45 * luck)) * (1 - 0.45 * edge);
      const y = b.origin.y + rise * age - 0.5 * GRAVITY * age * age;
      if (y < b.origin.y) continue; // back in the puddle
      const azimuth = i * GOLDEN;
      const lean = b.radius * (0.1 + 0.55 * edge) * (0.7 + 0.6 * ((i * 0.381) % 1));
      const out = reach * edge + lean * age;
      _pos.set(b.origin.x + Math.cos(azimuth) * out, y, b.origin.z + Math.sin(azimuth) * out);
      const stretch = 1 + Math.min(1.2, Math.abs(rise - GRAVITY * age) * 0.07);
      const size = b.look.size * (0.7 + 0.5 * ((i * 0.7) % 1));
      this.place(count++, size, size * stretch, b.look.color);
    }
    return count;
  }

  /** No floor to pool on: droplets fly out in every direction and fall. */
  private drawSplash(b: Burst, count: number): number {
    const age = b.age;
    for (let i = 0; i < DROPLETS; i++) {
      // A sphere of directions (Fibonacci), a little biased upward.
      const cy = 1 - ((i + 0.5) / DROPLETS) * 2;
      const ring = Math.sqrt(1 - cy * cy);
      const speed = b.look.out * b.radius * (0.45 + 0.55 * ((i * 0.381) % 1));
      _pos.set(
        b.origin.x + Math.cos(i * GOLDEN) * ring * speed * age,
        b.origin.y + (cy * speed + 1.5) * age - 0.5 * GRAVITY * age * age,
        b.origin.z + Math.sin(i * GOLDEN) * ring * speed * age,
      );
      const life = 1 - age / b.life;
      const size = b.look.size * (0.7 + 0.5 * ((i * 0.7) % 1)) * life;
      this.place(count++, size, size, b.look.color);
    }
    return count;
  }

  private place(i: number, width: number, height: number, color: number): void {
    this.drops.setMatrixAt(i, _matrix.compose(_pos, IDENTITY, _scale.set(width, height, width)));
    this.drops.setColorAt(i, _color.setHex(color));
  }

  dispose(): void {
    this.root.removeFromParent();
    for (const mesh of this.puddles) {
      mesh.geometry.dispose();
      mesh.material.dispose();
    }
    this.drops.geometry.dispose();
    this.drops.material.dispose();
    this.drops.dispose();
  }
}
