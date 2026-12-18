// The flask's burst (docs/characters/j-christ.md §5.1): a puddle that spreads on the ground, a
// fountain column that shoots up and collapses, and a crown of droplets arcing back down.
// Holy water is white-cyan and quick; wine is dark, thick and slow. Pooled. Render only.
import * as THREE from 'three';
import type { FlaskTuning } from '../flask/tuning';

/** Fountains alive at once; a new one recycles the oldest. */
const BURSTS = 3;
const DROPLETS = 18;
const GRAVITY = 14;
const GOLDEN = Math.PI * (3 - Math.sqrt(5));
const RISE_TIME = 0.15;
const COLLAPSE_TIME = 0.2;

interface Look {
  color: number;
  /** The column's radius as a share of the splash radius, and its opacity. */
  column: number;
  opacity: number;
  /** Droplet size, and how fast they leave the crown (a share of the radius per second). */
  size: number;
  out: number;
  additive: boolean;
}
const LOOKS: Record<'holy' | 'wine', Look> = {
  holy: { color: 0xbff2ff, column: 0.09, opacity: 0.55, size: 0.09, out: 0.55, additive: true },
  wine: { color: 0x5a0c1c, column: 0.13, opacity: 0.85, size: 0.17, out: 0.32, additive: false },
};

interface Burst {
  age: number;
  /** Seconds the whole burst lives. */
  life: number;
  radius: number;
  height: number;
  fountain: number;
  puddle: number;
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
    age: Infinity, life: 1, radius: 1, height: 1, fountain: 1, puddle: 1, look: LOOKS.holy,
    origin: new THREE.Vector3(),
  }));
  private readonly puddles: THREE.Mesh<THREE.CircleGeometry, THREE.MeshBasicMaterial>[];
  private readonly columns: THREE.Mesh<THREE.CylinderGeometry, THREE.MeshBasicMaterial>[];
  private readonly drops = new THREE.InstancedMesh(
    new THREE.SphereGeometry(1, 6, 5), new THREE.MeshBasicMaterial({ color: 0xffffff }),
    BURSTS * DROPLETS,
  );
  private cursor = 0;

  constructor(private readonly holy: FlaskTuning, private readonly wine: FlaskTuning) {
    const make = <T extends THREE.Mesh>(build: () => T): T[] => this.bursts.map(() => {
      const mesh = build();
      mesh.visible = false;
      this.root.add(mesh);
      return mesh;
    });
    const material = () => new THREE.MeshBasicMaterial({
      transparent: true, depthWrite: false, side: THREE.DoubleSide,
    });
    this.puddles = make(() => new THREE.Mesh(new THREE.CircleGeometry(1, 28).rotateX(-Math.PI / 2), material()));
    // Open at both ends, unit radius, standing on its base.
    this.columns = make(() => new THREE.Mesh(new THREE.CylinderGeometry(0.7, 1, 1, 14, 1, true).translate(0, 0.5, 0), material()));
    this.drops.frustumCulled = false;
    this.drops.count = 0;
    this.root.add(this.drops);
  }

  burst(mode: 'holy' | 'wine', x: number, y: number, z: number): void {
    const i = this.cursor;
    this.cursor = (this.cursor + 1) % BURSTS;
    const look = LOOKS[mode];
    const t = mode === 'holy' ? this.holy : this.wine;
    const b = this.bursts[i]!;
    b.age = 0;
    b.look = look;
    b.radius = t.splashRadius;
    b.height = t.fountainHeight;
    b.fountain = t.fountainTime;
    b.puddle = t.puddleLife;
    b.life = Math.max(t.puddleLife, t.fountainTime + COLLAPSE_TIME + 1.2);
    b.origin.set(x, y, z);
    for (const mesh of [this.puddles[i]!, this.columns[i]!]) {
      mesh.material.color.setHex(look.color);
      mesh.material.blending = look.additive ? THREE.AdditiveBlending : THREE.NormalBlending;
    }
  }

  update(frameDt: number): void {
    let count = 0;
    this.bursts.forEach((b, bi) => {
      const puddle = this.puddles[bi]!;
      const column = this.columns[bi]!;
      b.age += frameDt;
      if (b.age >= b.life) {
        puddle.visible = column.visible = false;
        return;
      }
      this.drawPuddle(b, puddle);
      this.drawColumn(b, column);
      count = this.drawCrown(b, count);
    });
    this.drops.count = count;
    this.drops.visible = count > 0;
    this.drops.instanceMatrix.needsUpdate = true;
    if (this.drops.instanceColor) this.drops.instanceColor.needsUpdate = true;
  }

  /** A disc that spreads to 0.6 of the radius, then fades over the puddle's life. */
  private drawPuddle(b: Burst, mesh: THREE.Mesh<THREE.CircleGeometry, THREE.MeshBasicMaterial>): void {
    mesh.visible = b.age < b.puddle;
    if (!mesh.visible) return;
    const spread = 1 - (1 - Math.min(1, b.age / 0.25)) ** 2;
    mesh.position.set(b.origin.x, b.origin.y + 0.03, b.origin.z);
    mesh.scale.setScalar(Math.max(0.01, 0.6 * b.radius * spread));
    mesh.material.opacity = 0.7 * (1 - b.age / b.puddle) * (b.look.additive ? 0.8 : 1);
  }

  /** Up to the full height in RISE_TIME, held, then collapsed. */
  private drawColumn(b: Burst, mesh: THREE.Mesh<THREE.CylinderGeometry, THREE.MeshBasicMaterial>): void {
    const rise = Math.min(1, b.age / RISE_TIME);
    const fall = Math.max(0, (b.age - b.fountain) / COLLAPSE_TIME);
    mesh.visible = fall < 1 && b.height > 0;
    if (!mesh.visible) return;
    const radius = Math.max(0.05, b.radius * b.look.column) * (1 - 0.6 * fall);
    mesh.position.copy(b.origin);
    mesh.scale.set(radius, Math.max(0.01, b.height * rise * (1 - fall)), radius);
    mesh.material.opacity = b.look.opacity * (1 - 0.4 * fall);
  }

  /** Droplets leave the column's top one after another and fall back into the puddle. */
  private drawCrown(b: Burst, count: number): number {
    for (let i = 0; i < DROPLETS; i++) {
      const launched = RISE_TIME + (i / DROPLETS) * b.fountain;
      const age = b.age - launched;
      if (age < 0) continue;
      const azimuth = i * GOLDEN;
      const out = b.look.out * b.radius * (0.55 + 0.45 * ((i * 0.381) % 1));
      const rise = 2 + 2.5 * ((i * 0.618) % 1);
      const y = b.origin.y + b.height + rise * age - 0.5 * GRAVITY * age * age;
      if (y < b.origin.y) continue; // landed in the puddle
      _pos.set(b.origin.x + Math.cos(azimuth) * out * age, y, b.origin.z + Math.sin(azimuth) * out * age);
      const size = b.look.size * (0.7 + 0.5 * ((i * 0.7) % 1));
      this.drops.setMatrixAt(count, _matrix.compose(_pos, IDENTITY, _scale.setScalar(size)));
      this.drops.setColorAt(count, _color.setHex(b.look.color));
      count++;
    }
    return count;
  }

  dispose(): void {
    this.root.removeFromParent();
    for (const mesh of [...this.puddles, ...this.columns]) {
      mesh.geometry.dispose();
      mesh.material.dispose();
    }
    this.drops.geometry.dispose();
    this.drops.material.dispose();
    this.drops.dispose();
  }
}
