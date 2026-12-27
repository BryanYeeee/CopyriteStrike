// F's monstrous grass arm (§11): bulging, thorned segments that burst out of his shoulder, end in a
// crowned fist, and wither back to nothing. Render only.
import {
  BoxGeometry, BufferAttribute, Color, ConeGeometry, Group, LatheGeometry, MathUtils, Mesh, MeshStandardMaterial,
  Quaternion, TorusGeometry, Vector2, Vector3, type BufferGeometry,
} from 'three';
import { mergeGeometries } from 'three/addons/utils/BufferGeometryUtils.js';
import { noise } from '../../../vfx/EnergyParticles';
import { Motes } from './Motes';

const SEGMENTS = 7;
/** How thick it is at each end, and how far its fist reaches past the wrist (m). */
const THIN = 0.42;
const THICK = 0.62;
const KNUCKLES = 0.95;
const FIST_SIZE = 1.6;
/** Each segment overlaps the next. */
const OVERLAP = 1.5;
const LEAVES = 40;
const OLIVE = 0x46561b, LEAF = 0x6d8a27, CURL = 0x232b0d, FIST = 0x56691f;
const FRESH = new Color(0xffffff), DRY = new Color(0x9a7a4a);
const UP = new Vector3(0, 1, 0);
const _way = new Vector3();
const _side = new Vector3();
const _at = new Vector3();
const _out = new Vector3();
const _turn = new Quaternion();
const _spin = new Quaternion();

function paint(part: BufferGeometry, color: number, uneven = 0): BufferGeometry {
  const flat = part.index ? part.toNonIndexed() : part;
  if (flat !== part) part.dispose();
  const rgb = new Color(color);
  const count = flat.getAttribute('position').count;
  const colors = new Float32Array(count * 3);
  for (let i = 0; i < count; i++) {
    const shade = 1 + uneven * (noise(Math.floor(i / 6) + 11) - 0.5);
    colors.set([rgb.r * shade, rgb.g * shade, rgb.b * shade], i * 3);
  }
  flat.setAttribute('color', new BufferAttribute(colors, 3));
  flat.deleteAttribute('uv');
  flat.computeVertexNormals();
  return flat;
}

function join(parts: BufferGeometry[]): BufferGeometry {
  const merged = mergeGeometries(parts);
  for (const part of parts) part.dispose();
  return merged;
}

/** A leaf-shaped thorn standing out from `at`, leaning toward the fist. */
function thorn(angle: number, height: number, from: number, size: number, lean: number): BufferGeometry {
  _out.set(Math.cos(angle), lean, Math.sin(angle)).normalize();
  return paint(new ConeGeometry(0.34 * size, size, 4).scale(1, 1, 0.4).translate(0, size * 0.42, 0)
    .applyQuaternion(_turn.setFromUnitVectors(UP, _out))
    .translate(Math.cos(angle) * from, height, Math.sin(angle) * from), LEAF, 0.35);
}

/** One metre long along +Y, a metre in radius at its fattest. */
function segment(): BufferGeometry {
  const outline = [[0.5, 0], [0.86, 0.14], [1, 0.38], [0.97, 0.62], [0.8, 0.86], [0.5, 1]].map(([x, y]) => new Vector2(x, y));
  const parts = [paint(new LatheGeometry(outline, 9), OLIVE, 0.4)];
  for (let i = 0; i < 13; i++) parts.push(thorn(i * 2.4, 0.14 + 0.72 * (i / 12), 0.86, 0.42 + 0.22 * noise(i + 3), 0.9));
  for (let i = 0; i < 4; i++) {
    const angle = 0.7 + i * 1.57;
    _out.set(Math.cos(angle), 0, Math.sin(angle));
    parts.push(paint(new TorusGeometry(0.2, 0.035, 4, 9, 4.8)
      .applyQuaternion(_turn.setFromUnitVectors(new Vector3(0, 0, 1), _out))
      .translate(_out.x * 0.98, 0.3 + 0.13 * i, _out.z * 0.98), CURL));
  }
  return join(parts);
}

/** Knuckles toward +Y, a metre from the wrist, inside a flared crown of thorns. */
function fist(): BufferGeometry {
  const box = (size: [number, number, number], at: [number, number, number], color = FIST) =>
    paint(new BoxGeometry(...size).translate(...at), color, 0.25);
  const parts = [box([1.5, 1.1, 1.25], [0, 0.75, 0]), box([0.42, 0.85, 0.5], [-0.85, 0.7, 0.35], LEAF)];
  for (let i = 0; i < 4; i++) parts.push(box([0.33, 0.55, 1.35], [(i - 1.5) * 0.38, 1.42, 0.02], i % 2 ? FIST : LEAF));
  for (let i = 0; i < 11; i++) parts.push(thorn(i * 2 * Math.PI / 11, 0.12, 0.72, 1.15 + 0.3 * noise(i + 40), 0.42));
  return join(parts);
}

export class GrassArm {
  readonly group = new Group();
  private readonly material = new MeshStandardMaterial({ vertexColors: true, roughness: 0.75, flatShading: true });
  private readonly pieces: readonly Mesh[];
  private readonly leaves = new Motes(LEAVES, 0xa8dc3a, 0.95);
  readonly meshes = [this.group, this.leaves.mesh];
  /** Bursts out from this long after the start to `contact` (s). */
  private from = 0;
  private readonly target = new Vector3();
  private readonly burst = new Vector3();
  private time = Infinity;
  private contact = 1;
  private pose = 1;
  private end = 1;

  constructor() {
    const trunk = segment();
    this.pieces = Array.from({ length: SEGMENTS + 1 }, (_, i) => {
      const mesh = new Mesh(i < SEGMENTS ? trunk : fist(), this.material);
      mesh.castShadow = true;
      mesh.frustumCulled = false;
      this.group.add(mesh);
      return mesh;
    });
    this.group.name = 'Grass arm';
    this.group.visible = false;
  }

  /** Out from `from` to `contact`, still until `pose`, and withered by `end` (s from now). */
  start(from: number, contact: number, pose: number, end: number, target: Readonly<Vector3>): void {
    this.time = 0;
    this.from = from;
    this.contact = contact;
    this.pose = pose;
    this.end = end;
    this.target.copy(target);
  }

  stop(): void { this.time = Infinity; }

  /** `lash`: how far it overshoots, as J's does. */
  update(dt: number, shoulder: Readonly<Vector3>, lash: number): void {
    this.time += dt;
    const { time, contact } = this;
    const grown = MathUtils.smoothstep(time, this.from, contact);
    const dry = MathUtils.smoothstep(time, this.pose, this.end);
    this.group.visible = grown > 0 && dry < 1;
    this.scatter(time - contact);
    if (!this.group.visible) return;
    const throb = 1 + 0.03 * Math.sin(time * 34) * (1 - dry);
    const length = Math.max(0.5, shoulder.distanceTo(this.target) * lash - KNUCKLES) * grown * (1 - 0.75 * dry);
    const girth = grown * throb * (1 - 0.85 * dry);
    this.material.color.lerpColors(FRESH, DRY, dry);
    _way.subVectors(this.target, shoulder).normalize();
    _side.crossVectors(_way, UP).normalize();
    _at.copy(shoulder).addScaledVector(_way, -0.15);
    const step = length / SEGMENTS;
    for (let i = 0; i <= SEGMENTS; i++) {
      const piece = this.pieces[i]!;
      const radius = MathUtils.lerp(THIN, THICK, i / SEGMENTS) * girth;
      piece.position.copy(_at);
      piece.quaternion.setFromUnitVectors(UP, _way).multiply(_spin.setFromAxisAngle(UP, 1.35 * i));
      if (i === SEGMENTS) piece.scale.setScalar(radius * FIST_SIZE);
      else piece.scale.set(radius * (i % 2 ? 0.88 : 1), step * OVERLAP, radius * (i % 2 ? 1 : 0.88));
      if (i === SEGMENTS) this.burst.copy(_at);
      _at.addScaledVector(_way, step);
      // Knotted rather than straight; dying, it curls up on itself.
      _at.addScaledVector(_side, 0.1 * grown * Math.sin(2.1 * i + 0.6));
      _way.applyAxisAngle(_side, 0.62 * dry);
    }
  }

  private scatter(age: number): void {
    this.leaves.begin();
    if (age >= 0 && age < 0.5) {
      const t = age / 0.5;
      for (let i = 0; i < LEAVES; i++) {
        const angle = i * 2.4, out = (0.8 + 2.4 * noise(i + 3)) * (1 - (1 - t) ** 2);
        this.leaves.add(
          this.burst.x + Math.cos(angle) * out, this.burst.y + 1.5 * (noise(i + 19) - 0.35) * out - t * t,
          this.burst.z + Math.sin(angle) * out, (0.09 + 0.12 * noise(i + 7)) * (1 - t),
        );
      }
    }
    this.leaves.end();
  }

  dispose(): void {
    this.group.removeFromParent();
    this.pieces[0]!.geometry.dispose();
    this.pieces[SEGMENTS]!.geometry.dispose();
    this.material.dispose();
    this.leaves.dispose();
  }
}
