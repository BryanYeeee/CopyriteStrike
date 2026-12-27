// The slash each of the flurry's hits leaves in the air (§14): a big jagged crescent that whips round
// and is gone. Render only.
import {
  BufferGeometry, DoubleSide, Float32BufferAttribute, Group, MathUtils, Matrix4, Mesh, MeshBasicMaterial, Vector3,
} from 'three';
import type { Limb } from './limbs';

const POOL = 6;
const LIFE = 0.26;
const STEPS = 9;
/** The crescent's half-width (rad). */
const SPAN = 1.3;
/** How each limb cuts: the plane's tilt about the way he strikes, and which way round it goes. */
const CUTS: Record<Limb, readonly [tilt: number, way: number]> = {
  fistR: [0.35, 1], fistL: [-0.35, -1], tail: [-0.12, 1], bite: [1, -1],
  wing: [0.8, -1], foot: [1.1, 1], headbutt: [-0.95, -1], spin: [0, 1],
};
const UP = new Vector3(0, 1, 0);
const _x = new Vector3();
const _y = new Vector3();
const _z = new Vector3();
const _matrix = new Matrix4();

/** Flat in XZ, bulging toward -Z, `thick` at its middle. */
function crescent(thick: number): BufferGeometry {
  const at: number[] = [], index: number[] = [];
  for (let i = 0; i <= STEPS; i++) {
    const a = MathUtils.lerp(-SPAN, SPAN, i / STEPS), full = Math.cos(a / SPAN * Math.PI / 2);
    // Its inner edge is torn.
    const inner = 1 - thick * full * (i % 2 ? 1 : 0.72);
    at.push(-Math.sin(a), 0, -Math.cos(a), -Math.sin(a) * inner, 0, -Math.cos(a) * inner);
    if (i < STEPS) index.push(2 * i, 2 * i + 1, 2 * i + 2, 2 * i + 1, 2 * i + 3, 2 * i + 2);
  }
  return new BufferGeometry().setAttribute('position', new Float32BufferAttribute(at, 3)).setIndex(index);
}

export class Swipes {
  readonly root = new Group();
  private readonly wide = crescent(0.62);
  private readonly core = crescent(0.3);
  private readonly pool = Array.from({ length: POOL }, () => {
    const make = (geometry: BufferGeometry, color: number, order: number): Mesh<BufferGeometry, MeshBasicMaterial> => {
      const mesh = new Mesh(geometry, new MeshBasicMaterial({ color, transparent: true, depthWrite: false, side: DoubleSide }));
      mesh.renderOrder = order;
      return mesh;
    };
    const root = new Group(), arc = new Group();
    const glow = make(this.wide, 0x19dbd8, 11), white = make(this.core, 0xffffff, 12);
    arc.add(glow, white);
    root.add(arc);
    root.visible = false;
    return { root, arc, glow, white, age: Infinity, way: 1, turns: 0 };
  });
  private next = 0;

  constructor() { this.root.add(...this.pool.map((s) => s.root)); }

  /** Round `middle`, out to `reach` metres toward `to`. */
  cut(limb: Limb, middle: Readonly<Vector3>, to: Readonly<Vector3>, reach: number): void {
    const [tilt, way] = CUTS[limb];
    // The whirl goes all the way round, on both sides at once.
    const round = limb === 'spin';
    for (let i = 0; i < (round ? 2 : 1); i++) {
      const s = this.pool[this.next]!;
      this.next = (this.next + 1) % POOL;
      _z.subVectors(middle, to);
      if (_z.lengthSq() < 1e-4) _z.set(0, 0, 1);
      if (round) _z.setY(0).multiplyScalar(i ? -1 : 1);
      _z.normalize();
      _x.crossVectors(UP, _z);
      if (_x.lengthSq() < 1e-4) _x.set(1, 0, 0);
      _x.normalize().applyAxisAngle(_z, tilt);
      _y.crossVectors(_z, _x);
      s.root.quaternion.setFromRotationMatrix(_matrix.makeBasis(_x, _y, _z));
      s.root.position.copy(middle);
      s.root.scale.setScalar(reach);
      s.way = way;
      s.turns = round ? 2.6 : 1.5;
      s.age = 0;
    }
  }

  update(dt: number): void {
    for (const s of this.pool) {
      s.age += dt;
      const t = s.age / LIFE;
      s.root.visible = t < 1;
      if (t >= 1) continue;
      // Through the target at once, then on past it, thinning.
      s.arc.rotation.y = s.way * s.turns * (0.42 - (1 - (1 - t) ** 3));
      s.arc.scale.setScalar(0.85 + 0.2 * t);
      s.glow.material.opacity = 0.85 * (1 - t ** 3);
      s.white.material.opacity = 1 - t * t;
    }
  }

  stop(): void {
    for (const s of this.pool) {
      s.age = Infinity;
      s.root.visible = false;
    }
  }

  dispose(): void {
    this.root.removeFromParent();
    this.wide.dispose();
    this.core.dispose();
    for (const s of this.pool) {
      s.glow.material.dispose();
      s.white.material.dispose();
    }
  }
}
