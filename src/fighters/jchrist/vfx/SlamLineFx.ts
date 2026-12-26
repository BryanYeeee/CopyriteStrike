// The slam line's look (docs/characters/j-christ.md §9.4): a jagged gold crack from the bite to
// the head of the line, with side branches and a white-hot core, a shockwave ring where the blade
// bit, and a row of light pillars, dust and flying sparks racing along it. Render only: it reads
// the line's state each frame and keeps nothing the sim could see. The jitter is a fixed hash of
// the piece's index, so it never flickers and never uses a random number.
import { nightSource } from '../../../render/NightLights';
import * as THREE from 'three';

const GOLD = 0xffd36b;
const WHITE = 0xfff4d6;
const DUST = 0xc9a86a;
const SPACING = 0.9;
const COLUMNS = 24;
const SPARKS = 36;
const SEGMENTS = 20;
const BRANCHES = 10;
const COLUMN_LIFE = 0.45;
const CRACK_LIFE = 0.9;
const RING_LIFE = 0.5;
const SPARK_LIFE = 0.6;
const _dir = new THREE.Vector3();
const _side = new THREE.Vector3();
const _a = new THREE.Vector3();
const _b = new THREE.Vector3();

/** What the effect reads of the line. */
export interface SlamLineView {
  readonly active: boolean;
  readonly origin: THREE.Vector3;
  readonly head: THREE.Vector3;
  readonly travelled: number;
  readonly sinceEnd: number;
}

/** A repeatable pseudo-random number in -1..1 for piece `i`, channel `c`. */
export function jitter(i: number, c: number): number {
  const x = Math.sin(i * 127.1 + c * 311.7) * 43758.5453;
  return (x - Math.floor(x)) * 2 - 1;
}

function glow(color: number, opacity = 0): THREE.MeshBasicMaterial {
  return new THREE.MeshBasicMaterial({
    color, transparent: true, opacity, depthWrite: false, blending: THREE.AdditiveBlending,
    side: THREE.DoubleSide, toneMapped: false,
  });
}

export class SlamLineFx {
  readonly root = new THREE.Group();
  private readonly flat = new THREE.PlaneGeometry(1, 1).rotateX(-Math.PI / 2);
  private readonly pillar = new THREE.CylinderGeometry(0.12, 0.3, 1, 8, 1, true).translate(0, 0.5, 0);
  private readonly puff = new THREE.SphereGeometry(0.3, 8, 6);
  private readonly spark = new THREE.BoxGeometry(0.06, 0.06, 0.22);
  private readonly ringGeometry = new THREE.RingGeometry(0.82, 1, 40).rotateX(-Math.PI / 2);
  private readonly gold = glow(GOLD);
  private readonly white = glow(WHITE);
  private readonly ring = new THREE.Mesh(this.ringGeometry, glow(GOLD));
  private readonly core = new THREE.Mesh(this.flat, this.white);
  private readonly segments: THREE.Mesh[] = [];
  private readonly branches: THREE.Mesh[] = [];
  private readonly pillars: THREE.Mesh[] = [];
  private readonly puffs: THREE.Mesh[] = [];
  private readonly sparks: THREE.Mesh[] = [];
  private readonly materials: THREE.Material[] = [];
  private readonly spill = nightSource(this.root, GOLD, 31, 8);
  private startedAt = Infinity;

  constructor() {
    this.spill.to = new THREE.Vector3();
    this.root.add(this.ring, this.core);
    const make = (list: THREE.Mesh[], geometry: THREE.BufferGeometry, color: number, count: number) => {
      for (let i = 0; i < count; i++) {
        const material = glow(color);
        this.materials.push(material);
        const mesh = new THREE.Mesh(geometry, material);
        mesh.visible = false;
        list.push(mesh);
        this.root.add(mesh);
      }
    };
    make(this.segments, this.flat, GOLD, SEGMENTS);
    make(this.branches, this.flat, GOLD, BRANCHES);
    make(this.pillars, this.pillar, WHITE, COLUMNS);
    make(this.puffs, this.puff, DUST, COLUMNS);
    make(this.sparks, this.spark, GOLD, SPARKS);
    this.root.visible = false;
  }

  /** Lays a thin flat bar from `from` to `to`, `width` wide, just above the ground. */
  private bar(mesh: THREE.Mesh, from: THREE.Vector3, to: THREE.Vector3, width: number, opacity: number): void {
    const length = from.distanceTo(to);
    mesh.visible = opacity > 0.01 && length > 0.01;
    if (!mesh.visible) return;
    mesh.position.addVectors(from, to).multiplyScalar(0.5);
    mesh.position.y += 0.05;
    mesh.rotation.y = Math.atan2(-(to.x - from.x), -(to.z - from.z)) + Math.PI / 2;
    mesh.scale.set(length, 1, width);
    (mesh.material as THREE.MeshBasicMaterial).opacity = opacity;
  }

  update(scene: THREE.Object3D | null, line: SlamLineView, speed: number): void {
    const fade = line.active ? 1 : 1 - line.sinceEnd / CRACK_LIFE;
    this.root.visible = fade > 0 && line.travelled > 0;
    if (!this.root.visible) {
      this.startedAt = Infinity;
      return;
    }
    if (scene && this.root.parent !== scene) scene.add(this.root);
    this.spill.from.copy(line.origin).y += 0.5;
    this.spill.to!.copy(line.head).y += 0.5;
    this.spill.gain = fade;
    // A new line restarts the ring.
    if (line.travelled > 0 && this.startedAt === Infinity) this.startedAt = line.active ? 0 : line.sinceEnd;
    const since = line.active ? line.travelled / Math.max(speed, 1) : line.travelled / Math.max(speed, 1) + line.sinceEnd;
    _dir.subVectors(line.head, line.origin).setY(0);
    const length = Math.max(_dir.length(), 0.01);
    _dir.divideScalar(length);
    _side.set(-_dir.z, 0, _dir.x);

    // The shockwave ring where the blade bit.
    const ringK = since / RING_LIFE;
    this.ring.visible = ringK < 1;
    this.ring.position.copy(line.origin).setY(line.origin.y + 0.06);
    this.ring.scale.setScalar(0.5 + 3.2 * Math.sqrt(Math.min(1, ringK)));
    (this.ring.material as THREE.MeshBasicMaterial).opacity = 0.9 * (1 - Math.min(1, ringK));

    // The white-hot core, thin, and the jagged crack round it.
    this.bar(this.core, line.origin, line.head, 0.1, 0.95 * fade);
    const step = length / SEGMENTS;
    _a.copy(line.origin);
    for (let i = 0; i < SEGMENTS; i++) {
      const edge = i === SEGMENTS - 1 ? 0 : 1;
      _b.copy(line.origin).addScaledVector(_dir, step * (i + 1))
        .addScaledVector(_side, jitter(i, 1) * 0.28 * edge);
      _b.y = line.origin.y + (line.head.y - line.origin.y) * ((i + 1) / SEGMENTS);
      // Wider at the bite, thinner toward the head.
      this.bar(this.segments[i]!, _a, _b, (0.42 - 0.22 * (i / SEGMENTS)) * (0.6 + 0.4 * fade), 0.85 * fade);
      _a.copy(_b);
    }
    // Short branches splitting off to either side.
    for (let i = 0; i < BRANCHES; i++) {
      const along = ((i + 0.5) / BRANCHES) * length;
      const out = (i % 2 ? 1 : -1) * (0.5 + 0.5 * Math.abs(jitter(i, 2)));
      _a.copy(line.origin).addScaledVector(_dir, along).addScaledVector(_side, out * 0.12);
      _b.copy(_a).addScaledVector(_dir, 0.5 + 0.4 * jitter(i, 3)).addScaledVector(_side, out * 1.1);
      this.bar(this.branches[i]!, _a, _b, 0.12, along <= line.travelled ? 0.6 * fade : 0);
    }

    // Pillars of light and dust racing along it.
    for (let i = 0; i < COLUMNS; i++) {
      const along = i * SPACING;
      const age = (line.travelled - along) / Math.max(speed, 1) + (line.active ? 0 : line.sinceEnd);
      const live = along <= line.travelled && age >= 0 && age < COLUMN_LIFE;
      const pillar = this.pillars[i]!;
      const puff = this.puffs[i]!;
      pillar.visible = puff.visible = live;
      if (!live) continue;
      const k = age / COLUMN_LIFE;
      const lateral = jitter(i, 4) * 0.35;
      pillar.position.copy(line.origin).addScaledVector(_dir, along).addScaledVector(_side, lateral);
      pillar.position.y = THREE.MathUtils.lerp(line.origin.y, line.head.y, along / length);
      puff.position.copy(pillar.position);
      // The light shoots up fast and thins; the dust rolls out and rises slowly.
      pillar.scale.set(1 - 0.6 * k, (1.6 + 1.2 * Math.abs(jitter(i, 5))) * Math.sin(Math.min(1, k * 2.2) * Math.PI / 2), 1 - 0.6 * k);
      (pillar.material as THREE.MeshBasicMaterial).opacity = 0.7 * (1 - k);
      puff.position.y += 0.2 + 0.6 * k;
      puff.position.addScaledVector(_side, jitter(i, 6) * 0.9 * k);
      puff.scale.setScalar(0.8 + 1.5 * k);
      (puff.material as THREE.MeshBasicMaterial).opacity = 0.35 * (1 - k);
    }

    // Sparks thrown up and out of the crack, each on its own arc.
    for (let i = 0; i < SPARKS; i++) {
      const along = ((i + 0.5) / SPARKS) * Math.max(line.travelled, 0.01);
      const age = (line.travelled - along) / Math.max(speed, 1) + (line.active ? 0 : line.sinceEnd) - 0.02 * (i % 3);
      const spark = this.sparks[i]!;
      spark.visible = age >= 0 && age < SPARK_LIFE;
      if (!spark.visible) continue;
      const vy = 3 + 2.5 * Math.abs(jitter(i, 7));
      const vs = jitter(i, 8) * 2.2;
      const vf = 1.2 * jitter(i, 9);
      spark.position.copy(line.origin).addScaledVector(_dir, along + vf * age).addScaledVector(_side, vs * age);
      spark.position.y = THREE.MathUtils.lerp(line.origin.y, line.head.y, along / length) + 0.1 + vy * age - 9 * age * age;
      spark.rotation.y = Math.atan2(vs, 1);
      spark.scale.setScalar(1 - age / SPARK_LIFE * 0.6);
      (spark.material as THREE.MeshBasicMaterial).opacity = 1 - age / SPARK_LIFE;
    }
  }

  dispose(): void {
    this.root.removeFromParent();
    for (const g of [this.flat, this.pillar, this.puff, this.spark, this.ringGeometry]) g.dispose();
    for (const m of [this.gold, this.white, this.ring.material as THREE.Material, ...this.materials]) m.dispose();
  }
}
