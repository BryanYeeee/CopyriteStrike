import * as T from 'three';
import { ARC, bay, BAYS, columns, GATE, RX, RZ, TUNNEL, WIDTH } from './layout';
import type { materials } from './materials';

type Palette = Pick<ReturnType<typeof materials>, 'stone' | 'trim' | 'bronze' | 'cloth'>;
const ivory = 0xefd7ad,
  stone = 0xcda77b,
  gold = 0xc58b3b,
  marble = 0xffe7be;
const red = 0x9c2021,
  charcoal = 0x372321;
const PI = Math.PI;

function shaft() {
  const g = new T.CylinderGeometry(0.86, 1, 1, 96, 3, true);
  const p = g.attributes.position;
  for (let i = 0; i < p.count; i++) {
    const x = p.getX(i),
      z = p.getZ(i);
    const groove = 1 - 0.048 * (1 + Math.cos(Math.atan2(x, z) * 24));
    p.setXYZ(i, x * groove, p.getY(i), z * groove);
  }
  g.computeVertexNormals();
  return g;
}

// Wedge stones fit together along radii, including the inside of the vault.
function wedge() {
  const g = new T.BoxGeometry();
  const p = g.attributes.position;
  for (let i = 0; i < p.count; i++) p.setX(i, p.getX(i) * (1 + 0.18 * p.getY(i)));
  g.computeVertexNormals();
  return g;
}

const shapes = {
  block: new T.BoxGeometry(),
  trim: new T.BoxGeometry(),
  bronze: new T.BoxGeometry(),
  shaft: shaft(),
  drum: new T.CylinderGeometry(1, 1, 1, 24),
  ring: new T.TorusGeometry(1, 0.13, 6, 32).rotateX(Math.PI / 2),
  scroll: new T.TorusGeometry(1, 0.26, 6, 16),
  coin: new T.CylinderGeometry(1, 1, 1, 16).rotateX(Math.PI / 2),
  wedge: wedge(),
  cord: new T.CylinderGeometry(1, 1, 1, 5),
  canvas: new T.PlaneGeometry(1, 1, 10, 14),
};
type Shape = keyof typeof shapes;
type Placement = { matrix: T.Matrix4; color: number };

class Mason {
  private readonly batches = new Map<Shape, Placement[]>();
  private readonly frame = new T.Matrix4();
  private readonly part = new T.Object3D();
  at(x: number, y: number, z: number, yaw = 0) {
    this.frame.makeRotationY(yaw).setPosition(x, y, z);
  }
  put(
    kind: Shape,
    color: number,
    x: number,
    y: number,
    z: number,
    sx: number,
    sy: number,
    sz: number,
    spin = 0,
    yaw = 0,
  ) {
    if (kind === 'trim' && color === gold) kind = 'bronze';
    this.part.position.set(x, y, z);
    this.part.rotation.set(0, yaw, spin, 'YXZ');
    this.part.scale.set(sx, sy, sz);
    this.part.updateMatrix();
    this.add(kind, color, this.part.matrix.clone().premultiply(this.frame));
  }
  line(a: T.Vector3, b: T.Vector3, r: number) {
    const dir = b.clone().sub(a);
    const size = new T.Vector3(r, dir.length(), r);
    const turn = new T.Quaternion().setFromUnitVectors(new T.Vector3(0, 1, 0), dir.normalize());
    this.add('cord', charcoal, new T.Matrix4().compose(a.clone().lerp(b, 0.5), turn, size));
  }
  private add(kind: Shape, color: number, matrix: T.Matrix4) {
    let batch = this.batches.get(kind);
    if (!batch) {
      batch = [];
      this.batches.set(kind, batch);
    }
    batch.push({ color, matrix });
  }
  finish(scene: T.Scene, m: Palette) {
    for (const [kind, parts] of this.batches) {
      const material =
        kind === 'block'
          ? m.stone
          : kind === 'canvas'
            ? m.cloth
            : kind === 'bronze' || kind === 'cord'
              ? m.bronze
              : m.trim;
      // A single batch for the entire bowl always intersects the camera. Split
      // dense details into compact arcs so Three can reject whole offscreen draws.
      const triangles = parts.length * shapes[kind].index!.count / 3;
      const arcs = triangles > 15_000 ? 8 : 1;
      const batches = Array.from({ length: arcs }, () => [] as Placement[]);
      for (const part of parts) {
        const e = part.matrix.elements;
        const angle = Math.atan2(e[12], e[14]); // instance translation in XZ
        const bucket = Math.floor((angle / (2 * PI) + 1) * arcs) % arcs;
        batches[bucket].push(part);
      }
      for (const batch of batches) {
        if (!batch.length) continue;
        const mesh = new T.InstancedMesh(shapes[kind], material, batch.length);
        const color = new T.Color();
        batch.forEach(({ matrix, color: hex }, i) => {
          mesh.setMatrixAt(i, matrix);
          mesh.setColorAt(i, color.setHex(hex));
        });
        if (kind === 'canvas') mesh.scale.z = RZ / RX;
        mesh.name = 'Colosseum ' + kind;
        scene.add(mesh);
      }
    }
  }
}

function pillar(b: Mason, r: number, h: number) {
  b.put('block', stone, 0, 0.73, 0, r * 2.82, 1.46, r * 2.82);
  b.put('trim', ivory, 0, 1.57, 0, r * 2.67, 0.27, r * 2.67);
  b.put('drum', stone, 0, 2.1, 0, r * 1.19, 0.96, r * 1.19);
  b.put('ring', marble, 0, 2.57, 0, r * 1.07, r * 0.78, r * 1.07);
  b.put('shaft', ivory, 0, (h - 1) / 2, 0, r, h - 6, r);
  for (const y of [3, h - 4.35, h - 3.85])
    b.put('ring', marble, 0, y, 0, r * (y === 3 ? 0.94 : 0.84), 0.92, r * (y === 3 ? 0.94 : 0.84));
  b.put('drum', stone, 0, h - 2.92, 0, r * 1.06, 2.09, r * 1.06);
  for (let j = 0; j < 4; j++) {
    const a = (j * PI) / 2;
    for (const sign of [-1, 1]) {
      const x = r * (Math.sin(a) + sign * 0.9 * Math.cos(a)),
        z = r * (Math.cos(a) - sign * 0.9 * Math.sin(a));
      b.put('scroll', ivory, x, h - 2.34, z, r * 0.34, r * 0.34, r * 0.36, 0, a);
      b.put('coin', gold, x, h - 2.34, z, r * 0.16, r * 0.16, r * 0.21, 0, a);
    }
  }
  b.put('trim', ivory, 0, h - 1.28, 0, r * 2.52, 0.95, r * 2.52);
  b.put('trim', stone, 0, h - 0.78, 0, r * 2.69, 0.28, r * 2.69);
  b.put('trim', marble, 0, h - 0.32, 0, r * 2.82, 0.64, r * 2.82);
}

function arch(b: Mason, spring: number, r: number, z: number, d: number, count: number, center = 0) {
  const t = r * 0.19;
  for (let k = 0; k < count; k++) {
    const a = (PI * (k + 0.5)) / count;
    const key = k === (count - 1) / 2;
    b.put(
      'wedge',
      key ? marble : k % 3 ? ivory : 0xd9ba90,
      center + (r + t / 2) * Math.cos(a),
      spring + (r + t / 2) * Math.sin(a),
      z,
      (r + t / 2) * 2 * Math.tan(PI / (2 * count)),
      key ? t * 1.23 : t,
      d + (key ? 0.42 : 0),
      a - PI / 2,
    );
  }
}

function standard(b: Mason, x: number, y: number, z: number, color: number, w: number, h: number) {
  b.put('trim', gold, x, y + h / 2, z, w + 1, 0.29, 0.36);
  b.put('trim', color, x, y, z, w, h, 0.21);
  for (const s of [-1, 1]) b.put('trim', gold, x + s * w * 0.43, y, z - 0.13, w * 0.038, h, 0.09);
  b.put('trim', gold, x, y - h * 0.43, z - 0.13, w, 0.25, 0.09);
  b.put('scroll', gold, x, y + 0.5, z - 0.16, w * 0.24, w * 0.24, 0.42);
  b.put('trim', ivory, x, y + 0.5, z - 0.19, w * 0.17, w * 0.17, 0.17, PI / 4);
}

function entrance(b: Mason, side: number) {
  b.at(0, 0, side * GATE, side === 1 ? 0 : PI);
  const color = side === 1 ? 0xa81b1c : 0x183b53;
  for (const sign of [-1, 1]) {
    b.put('block', stone, 14.5 * sign, 5, TUNNEL / 2, 3, 10, TUNNEL + 1);
    b.put('block', stone, sign * 18, 14, 2, 9, 28, 6);
    b.put('trim', ivory, sign * 18, 2, -1.4, 10, 4, 2);
    b.put('shaft', ivory, sign * 20, 14, -2, 1.48, 22, 1.48);
    standard(b, sign * 16, 14, -2.1, color, 4.8, 15);
    for (let k = 0; k < 5; k++) {
      const z = k * 8.5;
      b.put('block', stone, sign * 12.86, 4.5, z, 1.1, 9, 1.18);
      b.put('trim', ivory, sign * 12.8, 8.8, z, 1.72, 0.65, 1.72);
      b.put('trim', ivory, sign * 12.8, 0.57, z, 1.75, 1.14, 1.72);
    }
    b.put('trim', ivory, sign * 12.94, 1, TUNNEL / 2, 1, 1.2, TUNNEL);
  }
  arch(b, 9, WIDTH, TUNNEL / 2, TUNNEL, 21);
  for (let k = 0; k < 5; k++) arch(b, 9, WIDTH - 0.7, k * 8.5, 1.4, 21);
  // Fill the shoulders between the round arch and the level lintel.
  for (let j = -14; j <= 14; j++) {
    const bottom = 9 + Math.sqrt(Math.max(0, 14.7 ** 2 - j * j));
    b.put('block', stone, j, (bottom + 25) / 2, 2, 1.02, 25 - bottom, 3.9);
  }
  b.put('block', stone, 0, 26, 3, 44, 5, 8);
  b.put('trim', ivory, 0, 29, 3, 47, 1.33, 11);
  b.put('trim', gold, 0, 27.85, -1.22, 44, 0.45, 0.68);
  b.put('coin', gold, 0, 26, -1.65, 2.15, 2.15, 0.75);
  b.put('block', stone, 0, 26, 16, 31, 6, 21);
  for (const x of [-13, -6.5, 6.5, 13]) b.put('shaft', ivory, x, 35, 2, 0.84, 11, 0.84);
  b.put('trim', color, 0, 40.8, 4, 31, 1.65, 12);
  b.put('trim', gold, 0, 40.1, -2.1, 31, 0.38, 0.6);
  standard(b, 0, 35, 7, color, 8, 11);
  for (const s of [-1, 1]) standard(b, s * 12.6, 34, 1, color, 4.2, 13);
  b.put('block', charcoal, 0, 11, TUNNEL, 28, 24, 2);
  for (let j = -8; j <= 8; j++) b.put('trim', 0x6e4430, j * 1.55, 10, TUNNEL - 1.2, 1.48, 20, 0.5);
  for (const y of [2, 8, 15]) b.put('trim', charcoal, 0, y, TUNNEL - 1.5, 26, 0.7, 0.6);
}

function galleries(b: Mason) {
  for (let i = 0; i < BAYS; i++) {
    const lower = bay(i);
    const { x, z, yaw, length: w, gate } = lower;
    b.at(x, 0, z, yaw);
    if (!gate) {
      b.put('block', stone, 0, 7.5, 2.25, w + 0.36, 15, 4.5);
      for (const [y, h, d] of [
        [0.8, 1.6, 2],
        [3.6, 0.4, 1],
        [14.2, 1, 1.3],
        [15.1, 0.53, 1.74],
      ]) {
        b.put('trim', y === 3.6 ? gold : ivory, 0, y, 0, w + 0.22, h, d);
      }
      b.put('block', ivory, w / 2, 7.6, 0, 2.4, 15, 2);
      if (i % 2) standard(b, 0, 9.4, -0.52, red, 5.6, 10.8);
      else {
        b.put('trim', charcoal, 0, 6.6, -0.24, 7.1, 6, 0.54);
        arch(b, 9.5, 3.6, -0.42, 0.95, 11);
        b.put('coin', charcoal, 0, 9.5, -0.18, 3.61, 3.61, 0.55);
        for (let j = -3; j <= 3; j++) b.put('trim', gold, j, 7.93, -0.55, 0.12, 7.5, 0.21);
      }
    }
    // Stepped seating banks and horizontal marble promenades.
    for (let j = 0; j < 24; j++) {
      if (gate && j < 10) continue;
      const ring = bay(i, 4 + j * 2.22);
      b.at(ring.x, 0, ring.z, ring.yaw);
      const y = 16 + j * 1.51;
      b.put('trim', j % 8 === 0 ? ivory : 0x946a4f, 0, y - 1.35, 0, ring.length + 0.39, 2.7, 2.72);
      if (j % 8 === 0) b.put('trim', stone, 0, y - 1, -1.06, ring.length + 0.2, 2.6, 1.55);
    }
    const upper = bay(i, 61);
    b.at(upper.x, 0, upper.z, upper.yaw);
    const l = upper.length;
    for (let j = 0; j < 2; j++) {
      const base = 51 + j * 21;
      b.put('block', stone, 0, base + 1, 0, l + 0.72, 3.1, 9);
      b.put('trim', ivory, 0, base + 2.9, -0.2, l + 0.86, 0.85, 10.8);
      for (const sign of [-1, 1]) {
        const x = sign * l * 0.25;
        const r = l * 0.19;
        b.put('block', stone, x + l * 0.25, base + 10.1, 0, l * 0.12, 15, 8);
        arch(b, base + 11.5, r, 0, 8, 11, x);
        b.put('drum', ivory, x + l * 0.25, base + 10.7, -4.4, 1.16, 14.5, 1.16);
        b.put('block', 0x2f1e1a, x, base + 10, 6, l * 0.51, 18, 1);
        // Recessed infill gives the opening a curved silhouette.
        for (let k = 0; k < 8; k++) {
          const offset = ((k - 3.5) * r) / 4;
          const bottom = base + 11.5 + Math.sqrt((r * 1.12) ** 2 - offset ** 2);
          b.put(
            'trim',
            stone,
            x + offset,
            (bottom + base + 20) / 2,
            -2.4,
            r / 4 + 0.018,
            base + 20 - bottom,
            2.3,
          );
        }
        b.put('trim', ivory, x + l * 0.25, base + 17.7, -4.4, 3.35, 1.2, 3);
      }
      b.put('block', stone, 0, base + 19.6, 0, l + 0.55, 3, 9);
      if ((i + j) % 3 === 0) standard(b, 0, base + 12, -6.5, red, 5.5, 14.5);
    }
    b.put('trim', ivory, 0, 94, 0, l + 0.78, 2.4, 11.6);
    b.put('block', stone, 0, 97, 0, l + 0.7, 4.3, 7);
    b.put('trim', ivory, 0, 99.5, 0, l + 0.8, 1.35, 8.4);
  }
}

function canopy(b: Mason) {
  const point = (a: number, t: number) =>
    new T.Vector3(
      Math.sin(a) * T.MathUtils.lerp(RX + 61, RX * 0.67, t),
      101 + 19 * t - 10 * Math.sin(t * PI),
      Math.cos(a) * T.MathUtils.lerp(RZ + 61, RZ * 0.67, t),
    );
  const geo = shapes.canvas;
  // One panel per wedge, with a catenary dip and tension folds between ropes.
  // Share a circular template, then stretch the whole geometry to the oval.
  const pos = geo.attributes.position;
  for (let i = 0; i < pos.count; i++) {
    const u = geo.attributes.uv.getX(i),
      v = geo.attributes.uv.getY(i);
    const p = point((u - 0.5) * ARC * 0.992, v);
    p.y -= Math.sin(u * PI) * (3 + 0.45 * Math.cos(u * PI * 8));
    pos.setXYZ(i, p.x, p.y, Math.cos((u - 0.5) * ARC * 0.992) * T.MathUtils.lerp(RX + 61, RX * 0.67, v));
  }
  geo.computeVertexNormals();
  for (let i = 0; i < BAYS; i++) {
    const a = (i - 0.5) * ARC;
    b.at(0, 0, 0);
    b.put('canvas', i % 4 === 0 ? 0xae5329 : i % 2 ? 0xe4aa61 : 0xf2c888, 0, 0, 0, 1, 1, 1, 0, i * ARC);
    for (let j = 0; j < 5; j++) b.line(point(a, j / 5), point(a, (j + 1) / 5), 0.22);
    b.line(point(a, 1), point(a + ARC, 1), 0.44);
    const mast = point(a, 0);
    b.line(mast.clone().setY(88), mast.clone().setY(110), 0.54);
    b.line(mast.clone().setY(110), point(a, 1), 0.17);
  }
}

export function buildArchitecture(scene: T.Scene, materials: Palette) {
  const b = new Mason();
  for (const { x, z, r, height } of columns) {
    b.at(x, 0, z);
    pillar(b, r, height);
  }
  galleries(b);
  entrance(b, 1);
  entrance(b, -1);
  canopy(b);
  b.finish(scene, materials);
}
