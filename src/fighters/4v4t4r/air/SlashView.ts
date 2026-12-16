// Crescent blades of wind, and the fading marks where they were cut. Render only.
import {
  AdditiveBlending, BufferAttribute, BufferGeometry, DoubleSide, Group, InstancedMesh, Matrix4, MeshBasicMaterial,
  Vector3,
} from 'three';
import type { Projectiles } from '../../../combat/Projectiles';
import { SLASH_KIND } from './SlashMove';

const BLADES = 24;
const MARKS = 8;
const MARK_TIME = 0.3;
const WIDTH = 4;
/** The blade and two echoes rippling behind it: opacity, size, distance back. */
const LAYERS = [[0.9, 1, 0], [0.45, 0.85, 0.8], [0.2, 0.68, 1.6]] as const;
const UP = new Vector3(0, 1, 0);

const right = new Vector3();
const lift = new Vector3();
const axis = new Vector3();
const normal = new Vector3();
const back = new Vector3();
const place = new Vector3();
const scale = new Vector3();
const matrix = new Matrix4();

/** A boomerang lying in X/Z: the rounded elbow leads at -Z, the two arms sweep back to points. */
function boomerang(): BufferGeometry {
  const steps = 24;
  const positions: number[] = [];
  const edge = (i: number): [number, number, number, number] => {
    const u = i / steps - 0.5;
    const x = u * WIDTH;
    const z = 1.7 * Math.abs(2 * u) ** 1.5 - 0.6;
    const thick = 0.75 * Math.max(0, 1 - (2 * u) ** 2) ** 0.6;
    const ripple = 0.1 * Math.sin(u * 22);
    return [x, z, z + thick, ripple];
  };
  for (let i = 0; i < steps; i++) {
    const [x0, f0, b0, y0] = edge(i);
    const [x1, f1, b1, y1] = edge(i + 1);
    positions.push(x0, y0, f0, x1, y1, f1, x1, y1, b1, x0, y0, f0, x1, y1, b1, x0, y0, b0);
  }
  const geometry = new BufferGeometry();
  geometry.setAttribute('position', new BufferAttribute(new Float32Array(positions), 3));
  return geometry;
}

export class SlashView {
  readonly root = new Group();
  private readonly shape = boomerang();
  private readonly layers = LAYERS.map(([opacity]) => new InstancedMesh(this.shape, new MeshBasicMaterial({
    color: 0xfff1cf, transparent: true, opacity, depthWrite: false, side: DoubleSide, blending: AdditiveBlending,
  }), BLADES + MARKS));
  private readonly marks = Array.from({ length: MARKS }, () => ({
    at: new Vector3(), dir: new Vector3(), side: 1, age: MARK_TIME,
  }));
  private nextMark = 0;
  private time = 0;

  constructor() {
    for (const mesh of this.layers) {
      mesh.frustumCulled = false;
      mesh.count = 0;
      mesh.userData.skipSoulMask = true;
      this.root.add(mesh);
    }
  }

  flash(at: Vector3, dir: Vector3, side: number): void {
    const mark = this.marks[this.nextMark]!;
    this.nextMark = (this.nextMark + 1) % MARKS;
    mark.dir.copy(dir).normalize();
    mark.at.copy(at).addScaledVector(mark.dir, 1);
    mark.side = side;
    mark.age = 0;
  }

  update(projectiles: Projectiles, dt: number): void {
    this.time += dt;
    for (const mesh of this.layers) mesh.count = 0;
    let blades = 0;
    for (const p of projectiles.all) {
      if (!p.alive || p.kind.id !== SLASH_KIND || blades++ >= BLADES) continue;
      back.copy(p.velocity).normalize();
      // It opens out as it leaves the fan.
      this.blade(p.position, back, p.power, Math.min(1, 0.45 + p.age * 5), p.serial);
    }
    for (let i = 0; i < MARKS; i++) {
      const mark = this.marks[i]!;
      if (mark.age >= MARK_TIME) continue;
      mark.age += dt;
      this.blade(mark.at, mark.dir, mark.side, Math.max(0, 1 - mark.age / MARK_TIME) * 0.7, i);
    }
    for (const mesh of this.layers) mesh.instanceMatrix.needsUpdate = true;
  }

  reset(): void {
    for (const mark of this.marks) mark.age = MARK_TIME;
    for (const mesh of this.layers) mesh.count = 0;
  }

  /** Tipped across the line of flight. Side 1 runs high-right to low-left. */
  private blade(at: Vector3, dir: Vector3, side: number, size: number, seed: number): void {
    const forward = place.copy(dir);
    right.crossVectors(forward, UP);
    if (right.lengthSq() < 1e-6) right.set(1, 0, 0);
    right.normalize();
    lift.crossVectors(right, forward);
    axis.copy(right).addScaledVector(lift, side).normalize();
    scale.copy(forward).negate();
    normal.crossVectors(scale, axis);
    matrix.makeBasis(axis, normal, scale);
    const basis = baseMatrix.copy(matrix);
    for (let i = 0; i < LAYERS.length; i++) {
      const [, share, behind] = LAYERS[i]!;
      const wave = Math.sin(this.time * 24 - i * 1.6 + seed);
      place.copy(at).addScaledVector(dir, -behind).addScaledVector(normal, 0.16 * wave * i);
      scale.set(size * share * (1 + 0.06 * wave), size, size * share);
      const mesh = this.layers[i]!;
      mesh.setMatrixAt(mesh.count++, matrix.copy(basis).scale(scale).setPosition(place));
    }
  }
}

const baseMatrix = new Matrix4();
