// The grass sword's own blade, alive (§9.1): it stretches out along the stroke, snaps straight on
// contact, springs back, or coils round someone. It is the sword's model, bent; the hilt stays put.
import { BufferAttribute, MathUtils, Mesh, MeshStandardMaterial, Vector3, type BufferGeometry, type Object3D } from 'three';
import { noise } from '../../../vfx/EnergyParticles';
import { SIZE } from '../duo/formation';
import { Motes } from './Motes';
import { angleAt, swingAxis, swingDir, type Swing } from './moves';
import { sliceBlade } from './sliceBlade';
import { bladeOf } from './SwordView';

const BANDS = 64;
const NODES = BANDS + 1;
/** How much broader the blade gets at full stretch, and round someone. */
const BROAD = 3.4;
const SNUG = 1.7;
/** The share of the blade left to coil, and how often it goes round. */
const COIL_FROM = 0.4;
const TURNS = 3.25;
/** Keeps it out of the floor (m). */
const FLOOR = 0.08;
const LEAVES = 26;
const LEAF_TIME = 0.45;
const UP = new Vector3(0, 1, 0);
const _aim = new Vector3();
const _axis = new Vector3();
const _dir = new Vector3();
const _spot = new Vector3();
const _side = new Vector3();
const _along = new Vector3();
const _face = new Vector3();
const vectors = () => Array.from({ length: NODES }, () => new Vector3());

/** What it follows: F's stroke. */
export interface Lash {
  readonly move: Swing;
  /** 0 start, 1 contact, 2 end. */
  readonly q: number;
  readonly attacking: boolean;
  readonly aim: Readonly<Vector3>;
  readonly blade: Object3D;
  readonly floor: number;
}

export class LivingBlade {
  readonly mesh: Mesh<BufferGeometry, MeshStandardMaterial>;
  private readonly leaves = new Motes(LEAVES, 0xa8dc3a, 0.95);
  readonly meshes: readonly Object3D[];
  /** The blade as it was cut: across, along (0..1) and through. */
  private readonly rest: Float32Array;
  private readonly low: number;
  private readonly span: number;
  private readonly points = vectors();
  private readonly sides = vectors();
  private readonly oldPoints = vectors();
  private readonly oldSides = vectors();
  private broad = 1;
  private oldBroad = 1;
  /** Eases between a lash, a hold and rest. */
  private blend = 1;
  private blendTime = 0.08;
  private holding = false;
  private readonly from = new Vector3();
  private readonly to = new Vector3();
  private readonly held = new Vector3();
  private moved = 0;
  private moveTime = 0;
  private radius = 0.4;
  private leafAge = Infinity;
  private readonly crack = new Vector3();

  constructor() {
    const source = bladeOf();
    const geometry = sliceBlade(source, BANDS);
    source.dispose();
    const position = geometry.getAttribute('position') as BufferAttribute;
    geometry.computeBoundingBox();
    this.low = geometry.boundingBox!.min.y;
    this.span = geometry.boundingBox!.max.y - this.low;
    this.rest = new Float32Array(position.array);
    for (let i = 1; i < this.rest.length; i += 3) this.rest[i] = (this.rest[i]! - this.low) / this.span;
    this.mesh = new Mesh(geometry, new MeshStandardMaterial({ vertexColors: true, roughness: 0.48, flatShading: true }));
    this.mesh.name = 'Living blade';
    this.mesh.frustumCulled = this.mesh.visible = false;
    this.mesh.castShadow = true;
    this.meshes = [this.mesh, this.leaves.mesh];
  }

  /** Whoever it is wrapped round. */
  get grip(): Readonly<Vector3> | null { return this.holding ? this.held : null; }

  /** It has left the hilt: draw this instead of the stiff blade. */
  get out(): boolean { return this.mesh.visible; }

  /** Holds on to someone being moved to a point over `time`. */
  hold(aim: Readonly<Vector3>, x: number, y: number, z: number, time: number, radius: number): void {
    this.from.copy(this.holding ? this.held : aim);
    this.held.copy(this.from);
    if (!this.holding) this.ease(0.06);
    this.to.set(x, y, z);
    this.moved = 0;
    this.moveTime = time;
    this.radius = radius;
    this.holding = true;
  }

  letGo(): void {
    if (this.holding) this.ease(0.16);
    this.holding = false;
  }

  stop(): void { this.letGo(); }

  /** The tip has cracked. */
  burst(x: number, y: number, z: number): void {
    this.crack.set(x, y, z);
    this.leafAge = 0;
  }

  private ease(time: number): void {
    if (!this.mesh.visible) return;
    this.blend = 0;
    this.blendTime = time;
    for (let i = 0; i < NODES; i++) {
      this.oldPoints[i]!.copy(this.points[i]!);
      this.oldSides[i]!.copy(this.sides[i]!);
    }
    this.oldBroad = this.broad;
  }

  /** `grass`: he is holding this sword at all. */
  update(dt: number, lash: Lash, grass: boolean): void {
    this.leafAge += dt;
    this.leaves.begin();
    if (this.leafAge < LEAF_TIME) this.scatter(this.leafAge / LEAF_TIME);
    this.leaves.end();
    if (!grass) this.holding = false;
    this.blend = Math.min(1, this.blend + dt / this.blendTime);
    this.mesh.visible = grass && (this.holding || lash.attacking || this.blend < 1);
    if (!this.mesh.visible) {
      this.blend = 1;
      return;
    }
    lash.blade.updateWorldMatrix(true, false);
    if (this.holding) this.coil(dt, lash);
    else this.lash(lash);
    if (this.blend < 1) {
      const k = MathUtils.smoothstep(this.blend, 0, 1);
      for (let i = 0; i < NODES; i++) {
        this.points[i]!.lerpVectors(this.oldPoints[i]!, this.points[i]!, k);
        this.sides[i]!.lerpVectors(this.oldSides[i]!, this.sides[i]!, k);
      }
      this.broad = MathUtils.lerp(this.oldBroad, this.broad, k);
    }
    this.draw(lash.blade);
  }

  private lash({ move, q, attacking, aim, blade, floor }: Lash): void {
    const e = blade.matrixWorld.elements;
    const root = this.points[0]!.set(0, this.low, 0).applyMatrix4(blade.matrixWorld);
    const stiff = _along.set(e[4]!, e[5]!, e[6]!).multiplyScalar(this.span).length();
    _along.normalize();
    _aim.subVectors(aim, root);
    const reach = Math.max(stiff, _aim.length());
    _aim.normalize();
    // Out late and fast, a held beat at full stretch, and back.
    const out = !attacking ? 0 : q < 1 ? MathUtils.smoothstep(q, 0.42, 0.98) ** 1.6 : 1 - MathUtils.smoothstep(q, 1.32, 1.95);
    const length = MathUtils.lerp(stiff, reach, out);
    const loose = MathUtils.smoothstep(length / stiff, 1, 2.5);
    this.broad = MathUtils.lerp(1, BROAD, out);
    swingAxis(move, _aim, _axis);
    // The tip trails the hand, and catches up on contact.
    const lag = q < 1 ? 0.34 * (1 - MathUtils.smoothstep(q, 0.72, 1)) : 0;
    const over = q > 1 ? 1 - out : 1;
    const ripple = q > 1 ? 0.05 * length * Math.sin(Math.PI * out) : 0;
    _side.set(e[0]!, e[1]!, e[2]!).normalize();
    for (let i = 0; i < NODES; i++) {
      const s = i / BANDS;
      swingDir(move, _aim, over * angleAt(move, Math.max(0, q - lag * s)), _dir);
      _dir.lerpVectors(_along, _dir, loose).normalize();
      if (i) this.points[i]!.copy(this.points[i - 1]!).addScaledVector(_dir, length / BANDS);
      // Half edge-on, half flat, so it never thins to a line from behind.
      _face.crossVectors(_axis, _dir).add(_axis).normalize();
      this.sides[i]!.lerpVectors(_side, _face, loose);
    }
    if (loose > 0) {
      for (let i = 1; i < NODES; i++) {
        const s = i / BANDS;
        const point = this.points[i]!;
        point.addScaledVector(_axis, ripple * s * Math.sin(11 * s - 26 * q));
        point.y = Math.max(point.y, MathUtils.lerp(point.y, floor + FLOOR, loose));
      }
    }
  }

  private coil(dt: number, { blade }: Lash): void {
    this.moved += dt;
    const { held, radius } = this;
    held.lerpVectors(this.from, this.to, this.moveTime > 0 ? Math.min(1, this.moved / this.moveTime) : 1);
    const root = this.points[0]!.set(0, this.low, 0).applyMatrix4(blade.matrixWorld);
    this.broad = SNUG;
    const snug = radius * 1.18;
    _dir.subVectors(root, held).setY(0).normalize();
    const start = Math.atan2(_dir.z, _dir.x);
    const top = radius * 1.3;
    _spot.set(held.x + _dir.x * snug, held.y + top, held.z + _dir.z * snug);
    const sag = 0.02 * root.distanceTo(_spot);
    for (let i = 0; i < NODES; i++) {
      const s = i / BANDS;
      const point = this.points[i]!;
      if (s < COIL_FROM) {
        const t = s / COIL_FROM;
        point.lerpVectors(root, _spot, t).y -= sag * Math.sin(Math.PI * t);
      } else {
        const t = (s - COIL_FROM) / (1 - COIL_FROM);
        const angle = start + 2 * Math.PI * TURNS * t;
        point.set(held.x + Math.cos(angle) * snug, held.y + top * (1 - 2 * t), held.z + Math.sin(angle) * snug);
      }
      this.sides[i]!.copy(UP);
    }
  }

  /** Lays the cut blade along the points. */
  private draw(blade: Object3D): void {
    const position = this.mesh.geometry.getAttribute('position') as BufferAttribute;
    const { array } = position;
    const { rest } = this;
    const e = blade.matrixWorld.elements;
    const scale = Math.hypot(e[0]!, e[1]!, e[2]!) * this.broad;
    let node = -1;
    for (let i = 0; i < rest.length; i += 3) {
      const at = rest[i + 1]! * BANDS;
      const k = Math.min(BANDS - 1, Math.floor(at));
      if (k !== node) {
        node = k;
        _along.subVectors(this.points[k + 1]!, this.points[k]!).normalize();
        _side.copy(this.sides[k]!);
        _side.addScaledVector(_along, -_side.dot(_along)).normalize();
        _face.crossVectors(_side, _along);
      }
      const p = this.points[k]!, n = this.points[k + 1]!;
      const t = at - k, x = rest[i]! * scale, z = rest[i + 2]! * scale;
      array[i] = p.x + (n.x - p.x) * t + _side.x * x + _face.x * z;
      array[i + 1] = p.y + (n.y - p.y) * t + _side.y * x + _face.y * z;
      array[i + 2] = p.z + (n.z - p.z) * t + _side.z * x + _face.z * z;
    }
    position.needsUpdate = true;
  }

  private scatter(t: number): void {
    const { crack } = this;
    for (let i = 0; i < LEAVES; i++) {
      const angle = i * 2.4;
      const out = SIZE * (0.6 + 1.6 * noise(i + 3)) * (1 - (1 - t) ** 2);
      this.leaves.add(
        crack.x + Math.cos(angle) * out, crack.y + SIZE * (noise(i + 19) * 1.2 - 0.4) * out - 0.6 * t * t,
        crack.z + Math.sin(angle) * out, SIZE * (0.08 + 0.1 * noise(i + 7)) * (1 - t),
      );
    }
  }

  dispose(): void {
    this.mesh.removeFromParent();
    this.mesh.geometry.dispose();
    this.mesh.material.dispose();
    this.leaves.dispose();
  }
}
