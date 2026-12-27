import {
  BufferAttribute, BufferGeometry, Color, CylinderGeometry, ExtrudeGeometry,
  Mesh, MeshStandardMaterial, Path, Shape, Vector2,
} from 'three';
import { mergeGeometries } from 'three/addons/utils/BufferGeometryUtils.js';
import { SWORDS, type Sword } from '../arsenal/swords';

type Point = [number, number];

function octagon(x: number, y: number, rx: number, ry = rx): Point[] {
  return Array.from({ length: 8 }, (_, i) => {
    const a = (i + 0.5) * Math.PI / 4;
    return [x + rx * Math.cos(a), y + ry * Math.sin(a)];
  });
}

const points = (outline: Point[]) => outline.map(([x, y]) => new Vector2(x, y));

function paint(part: BufferGeometry, color: number) {
  const rgb = new Color(color);
  const colors = new Float32Array(part.getAttribute('position').count * 3);
  for (let i = 0; i < colors.length; i += 3) rgb.toArray(colors, i);
  part.setAttribute('color', new BufferAttribute(colors, 3));
}

/** Three overlapping strips wrap diagonally around the sword forearm. */
function grassBracelet() {
  const strips = [0x587b16, 0x8ab324, 0x729915].map((color, i) => {
    const strip = new CylinderGeometry(0.07, 0.062, 0.039, 8);
    strip.rotateY(Math.PI / 8).translate(0, (i - 1) * 0.033, 0);
    const p = strip.getAttribute('position');
    for (let j = 0; j < p.count; j++) p.setY(j, p.getY(j) + 0.26 * p.getX(j));
    paint(strip, color);
    return strip;
  });
  const geometry = mergeGeometries(strips);
  for (const strip of strips) strip.dispose();
  const band = new Mesh(geometry, new MeshStandardMaterial({ vertexColors: true, flatShading: true }));
  band.name = 'Grass bracelet';
  band.position.y = -0.237;
  band.visible = false;
  band.castShadow = true;
  return band;
}

/** The colours that are blade; the rest is hilt. */
const BLADES: Record<Sword['name'], readonly number[]> = {
  Gold: [0xffed72, 0xffb71b, 0xb87712], Green: [0x8abe28, 0xc5ec48], Red: [0xfb191d, 0xb90016], Purple: [0xb3a0dc, 0xe2d6ff, 0x665098],
};

/** Cut the silhouettes in the blade's XY plane. Increasing depths put the
 * details on both faces, so they read during the backswing too. */
function buildSword(name: Sword['name'], only?: 'blade' | 'hilt') {
  const parts: ExtrudeGeometry[] = [];
  let guardOffset = 0;
  function plate(color: number, depth: number, outline: Point[], hole?: Point[]) {
    if (only && BLADES[name].includes(color) !== (only === 'blade')) return;
    const shape = new Shape(points(outline));
    if (hole) shape.holes.push(new Path(points(hole)));
    const part = new ExtrudeGeometry(shape, { depth, bevelEnabled: false }).translate(0, guardOffset, -depth / 2);
    paint(part, color);
    parts.push(part);
  }

  function grip(base: number, wrap: number) {
    plate(base, 0.052, [[-0.028, -0.18], [0.028, -0.18], [0.028, 0.18], [-0.028, 0.18]]);
    for (let i = 0; i < 5; i++) {
      const y = i * 0.06 - 0.16;
      plate(wrap, 0.06, [[-0.031, y], [0.031, y + 0.028], [0.031, y + 0.049], [-0.031, y + 0.021]]);
    }
  }

  switch (name) {
    case 'Gold': {
      // Chipped edges, scored faces and a ruby set into the dark pommel.
      grip(0x151c32, 0x52627a);
      plate(0xffed72, 0.058, [[0, 0.18], [-0.082, 0.18], [-0.082, 0.52], [-0.048, 0.54],
        [-0.082, 0.56], [-0.082, 1.08], [-0.05, 1.095], [-0.073, 1.11], [-0.047, 1.13],
        [-0.082, 1.14], [-0.082, 1.31], [0, 1.4]]);
      plate(0xffb71b, 0.058, [[0, 0.18], [0.082, 0.18], [0.082, 0.64], [0.045, 0.665],
        [0.082, 0.69], [0.082, 1.16], [0.05, 1.18], [0.082, 1.2], [0.082, 1.31], [0, 1.4]]);
      for (const [x, y] of [[-0.04, 0.36], [0.038, 0.58], [-0.04, 0.96], [0.038, 1.08]] as const) {
        for (const side of [-1, 1]) {
          const dx = 0.027 * side;
          plate(0xb87712, side > 0 ? 0.062 : 0.064, [[x - dx, y - 0.029], [x + dx, y + 0.029],
            [x + dx, y + 0.043], [x - dx, y - 0.015]]);
        }
      }
      plate(0x121729, 0.14, [[-0.19, 0.125], [0.19, 0.125], [0.19, 0.22], [-0.19, 0.22]]);
      plate(0x343956, 0.143, [[-0.19, 0.198], [0.19, 0.198], [0.19, 0.22], [-0.19, 0.22]]);
      plate(0x151931, 0.105, octagon(0, -0.18, 0.079));
      plate(0xff2437, 0.12, octagon(0, -0.18, 0.037));
      break;
    }
    case 'Green':
      // Swept grass blade and folded leaves running into a split grip.
      plate(0x8abe28, 0.056, [[-0.066, 0.15], [-0.06, 0.65], [-0.08, 1.03], [-0.154, 1.4],
        [-0.055, 1.24], [0.026, 1], [0.067, 0.66], [0.072, 0.15]]);
      plate(0xc5ec48, 0.059, [[-0.066, 0.15], [-0.06, 0.65], [-0.08, 1.03], [-0.154, 1.4],
        [-0.03, 1.01], [0.003, 0.65], [0.005, 0.15]]);
      plate(0x66971d, 0.06, [[-0.065, 0.16], [-0.031, 0.1], [-0.031, -0.11], [-0.14, -0.3], [0, -0.22],
        [0.117, -0.282], [0.031, -0.095], [0.031, 0.1], [0.07, 0.16], [0.23, 0.35], [0.152, 0.329], [0.19, 0.425], [-0.03, 0.22]]);
      plate(0x9acf25, 0.104, [[0.07, 0.11], [-0.192, 0.202], [-0.15, 0.224],
        [-0.247, 0.315], [0.07, 0.217]]);
      plate(0x456d15, 0.108, [[-0.06, 0.186], [0.063, 0.134], [0.063, 0.152], [-0.06, 0.204]]);
      break;
    case 'Red':
      grip(0x6f3223, 0xab5a3a);
      plate(0xb20b15, 0.06, [[-0.022, -0.18], [-0.022, -0.33], [0.024, -0.28], [0.024, -0.18]]);
      plate(0xed1423, 0.102, octagon(0, -0.18, 0.057));
      // Raise the deeper guards without pulling the pommel into the fist.
      guardOffset = 0.085;
      plate(0xfb191d, 0.057, [[-0.071, 0.31], [0, 0.31], [0, 1.41], [-0.071, 1.26]]);
      plate(0xb90016, 0.057, [[0.071, 0.31], [0, 0.31], [0, 1.41], [0.071, 1.26]]);
      plate(0x98091b, 0.08, [[-0.023, 0.025], [0.023, 0.025], [0.023, 0.34], [-0.023, 0.34]]);
      plate(0xb40817, 0.089, [[-0.274, 0.153], [0.274, 0.153], [0.274, 0.207], [-0.274, 0.207]]);
      for (const s of [-1, 1]) plate(0xd80815, 0.094, octagon(0.275 * s, 0.18, 0.045, 0.062));
      plate(0xe41422, 0.104, octagon(0, 0.18, 0.182), octagon(0, 0.18, 0.132));
      break;
    case 'Purple':
      grip(0x43145a, 0x792f90);
      plate(0x9142fb, 0.11, octagon(0, -0.193, 0.086));
      plate(0xd6a9ff, 0.116, octagon(-0.029, -0.164, 0.016, 0.028));
      guardOffset = 0.085;
      plate(0xb3a0dc, 0.06, [[-0.085, 0.208], [-0.067, 0.77], [0, 1.44], [0, 0.208]]);
      plate(0xe2d6ff, 0.06, [[0.085, 0.208], [0.067, 0.77], [0, 1.44], [0, 0.208]]);
      plate(0x665098, 0.064, [[-0.009, 0.3], [0, 1.29], [0.009, 0.3]]);
      plate(0x6127bb, 0.081, [[-0.305, 0.18], [0, 0.27], [0.305, 0.18], [0, 0.09]]);
      plate(0x8642fa, 0.115, octagon(0, 0.18, 0.168, 0.182));
      plate(0x561266, 0.121, [[-0.16, 0.18], [0, 0.244], [0.16, 0.18], [0, 0.116]]);
      plate(0xbbfff4, 0.13, octagon(0, 0.18, 0.102, 0.126));
      plate(0xf71935, 0.14, octagon(0, 0.18, 0.023, 0.086));
      break;
  }
  const geometry = mergeGeometries(parts);
  for (const part of parts) part.dispose();
  return geometry;
}

/** The grass sword's blade alone, for the whip. */
export const bladeOf = (): BufferGeometry => buildSword('Green', 'blade');
/** What sticks out of the backpack. */
export const hiltOf = (name: Sword['name']): BufferGeometry => buildSword(name, 'hilt');

/** One draw call on the existing wrist, with the same axis as the slash ribbon. */
export class SwordView extends Mesh<BufferGeometry, MeshStandardMaterial> {
  readonly bracelet = grassBracelet();

  /** The grass sword without its blade, while that is out as the whip. */
  private hilt: BufferGeometry | null = null;
  private whole: BufferGeometry | null = null;

  constructor() {
    super(buildSword(SWORDS[0].name), new MeshStandardMaterial({ vertexColors: true, roughness: 0.48 }));
    this.name = SWORDS[0].name + ' sword';
    this.rotation.set(-Math.PI / 2, -0.38, 0);
    this.position.y = -0.06;
    this.castShadow = true;
  }

  equip(sword: Sword): void {
    const name = sword.name + ' sword';
    if (this.name === name) return;
    this.bare(false);
    this.name = name;
    this.bracelet.visible = sword.name !== 'Green'; // grass coils up while it is stowed
    this.geometry.dispose();
    this.geometry = buildSword(sword.name);
  }

  /** The grass sword grows out of his wrist as the coil round it unwinds: 0 all coil, 1 all sword. */
  grow(share: number): void {
    const wide = Math.min(1, 0.35 + 0.65 * share);
    this.scale.set(wide, Math.max(0.02, share), wide);
    if (this.name !== 'Green sword') {
      this.bracelet.scale.setScalar(1);
      this.bracelet.rotation.y = 0;
      return;
    }
    const left = Math.max(0, 1 - share);
    this.bracelet.visible = left > 0.02;
    this.bracelet.scale.set(1 + 0.5 * share, Math.max(0.05, left), 1 + 0.5 * share);
    this.bracelet.rotation.y = 9 * share;
  }

  /** Shows the hilt alone. Only the grass sword's blade comes off. */
  bare(on: boolean): void {
    if (on === !!this.whole || (on && this.name !== 'Green sword')) return;
    if (on) {
      this.whole = this.geometry;
      this.geometry = this.hilt ??= buildSword('Green', 'hilt');
    } else {
      this.geometry = this.whole!;
      this.whole = null;
    }
  }

  dispose(): void {
    this.bare(false);
    this.hilt?.dispose();
    this.bracelet.removeFromParent();
    this.bracelet.geometry.dispose();
    this.bracelet.material.dispose();
    this.removeFromParent();
    this.geometry.dispose();
    this.material.dispose();
  }
}
