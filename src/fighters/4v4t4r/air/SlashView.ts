// Crescent blades of wind, and the fading marks where they were cut. Render only.
import { BoxGeometry, Group, InstancedMesh, Matrix4, MeshBasicMaterial, Quaternion, Vector3 } from 'three';
import type { Projectiles } from '../../../combat/Projectiles';
import { SLASH_KIND } from './SlashMove';

const BLADES = 24;
const SEGMENTS = 11;
const MARKS = 8;
const MARK_TIME = 0.3;
const WIDTH = 2.4;
const UP = new Vector3(0, 1, 0);

const right = new Vector3();
const lift = new Vector3();
const forward = new Vector3();
const axis = new Vector3();
const out = new Vector3();
const place = new Vector3();
const scale = new Vector3();
const turn = new Quaternion();
const matrix = new Matrix4();
const X = new Vector3(1, 0, 0);

export class SlashView {
  readonly root = new Group();
  private readonly mesh = new InstancedMesh(new BoxGeometry(1, 1, 1),
    new MeshBasicMaterial({ color: 0xfff1cf, transparent: true, opacity: 0.85, depthWrite: false }),
    (BLADES + MARKS) * SEGMENTS);
  private readonly marks = Array.from({ length: MARKS }, () => ({
    at: new Vector3(), dir: new Vector3(), side: 1, age: MARK_TIME,
  }));
  private nextMark = 0;

  constructor() {
    this.mesh.frustumCulled = false;
    this.mesh.count = 0;
    this.mesh.userData.skipSoulMask = true;
    this.root.add(this.mesh);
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
    this.mesh.count = 0;
    let blades = 0;
    for (const p of projectiles.all) {
      if (!p.alive || p.kind.id !== SLASH_KIND || blades++ >= BLADES) continue;
      forward.copy(p.velocity).normalize();
      this.crescent(p.position, forward, p.power, 1);
    }
    for (const mark of this.marks) {
      if (mark.age >= MARK_TIME) continue;
      mark.age += dt;
      this.crescent(mark.at, mark.dir, mark.side, Math.max(0, 1 - mark.age / MARK_TIME) * 0.6);
    }
    this.mesh.instanceMatrix.needsUpdate = true;
  }

  reset(): void {
    for (const mark of this.marks) mark.age = MARK_TIME;
    this.mesh.count = 0;
  }

  /** An arc across the line of flight, its middle leading. Side 1 runs high-right to low-left. */
  private crescent(at: Vector3, dir: Vector3, side: number, strength: number): void {
    right.crossVectors(dir, UP);
    if (right.lengthSq() < 1e-6) right.set(1, 0, 0);
    right.normalize();
    lift.crossVectors(right, dir);
    axis.copy(right).addScaledVector(lift, side).normalize();
    turn.setFromUnitVectors(X, axis);
    for (let i = 0; i < SEGMENTS; i++) {
      const u = i / (SEGMENTS - 1) - 0.5;
      const thick = (1 - (2 * u) ** 2) * 0.85 + 0.15;
      out.copy(at).addScaledVector(axis, u * WIDTH).addScaledVector(dir, -2.4 * u * u);
      place.copy(out);
      scale.set(WIDTH / SEGMENTS * 1.3, 0.16 * thick * strength, 0.34 * thick * strength);
      this.mesh.setMatrixAt(this.mesh.count++, matrix.compose(place, turn, scale));
    }
  }
}
