// J as a parasol (§13): a round, scalloped golden canopy wearing his face, his arms the straps that
// hold F by the back. Render only.
import { BufferAttribute, BufferGeometry, Color, DoubleSide, Group, MathUtils, Mesh, MeshStandardMaterial, Vector3 } from 'three';
import { damp } from '../../../core/math';
import { SIZE } from '../duo/formation';
import type { ProceduralRig } from '../../../presentation/ProceduralRig';
import { makeJFace } from '../view/look';
import { Tendril } from '../view/Tendril';

const GORES = 10;
const AROUND = GORES * 6;
const RINGS = 9;
const RADIUS = 1.4 * SIZE;
const HEIGHT = 0.95 * SIZE;
/** How far round the dome's section goes (rad). */
const SECTION = 1.45;
/** The face: where on the dome (m), how big, and how far it leans back with it (rad). */
const FACE_UP = 0.06 * SIZE;
const FACE_OUT = 1.16 * SIZE;
const FACE_SIZE = 2;
/** It lies this flat on the cloth. */
const FACE_DEEP = 1.1;
const FACE_LEAN = 0.58;
const GOLD = new Color(0xffc02a), HONEY = new Color(0xf7a514);
/** The arms leave the rim here, to the sides (share of the radius). */
const STRAP = 0.8;
/** Leans into the drift, and rocks. */
const LEAN = 0.035;
const ROCK = 0.07;
const _at = new Vector3();
const _back = new Vector3();

function canopy(): BufferGeometry {
  const count = (RINGS + 1) * (AROUND + 1);
  const positions = new Float32Array(count * 3), colors = new Float32Array(count * 3), index: number[] = [];
  for (let r = 0; r <= RINGS; r++) {
    for (let a = 0; a <= AROUND; a++) {
      const t = r / RINGS, angle = 2 * Math.PI * a / AROUND, i = r * (AROUND + 1) + a;
      const puff = Math.abs(Math.sin(GORES * angle / 2));
      const wide = RADIUS * Math.sin(SECTION * t) * (1 + 0.07 * puff * t);
      positions[i * 3] = Math.sin(angle) * wide;
      positions[i * 3 + 1] = HEIGHT * Math.cos(SECTION * t) + (0.07 * puff - 0.05) * t - 0.2 * puff * t ** 6;
      positions[i * 3 + 2] = Math.cos(angle) * wide;
      GOLD.clone().lerp(HONEY, 1 - MathUtils.smoothstep(puff, 0.1, 0.55)).toArray(colors, i * 3);
      if (r < RINGS && a < AROUND) index.push(i, i + AROUND + 1, i + 1, i + 1, i + AROUND + 1, i + AROUND + 2);
    }
  }
  const geometry = new BufferGeometry();
  geometry.setAttribute('position', new BufferAttribute(positions, 3));
  geometry.setAttribute('color', new BufferAttribute(colors, 3));
  geometry.setIndex(index);
  geometry.computeVertexNormals();
  return geometry;
}

export class Parasol {
  readonly root = new Group();
  private readonly body = new Group();
  private readonly dome = new Mesh(canopy(), new MeshStandardMaterial({ vertexColors: true, roughness: 0.6, side: DoubleSide }));
  private readonly face: ProceduralRig = makeJFace();
  private readonly straps = [new Tendril(0xffb514, 8), new Tendril(0xffb514, 8)] as const;
  private readonly last = new Vector3();
  private readonly speed = new Vector3();
  private time = 0;
  /** 0 folded, 1 open. */
  open = 0;
  private wasOpen = false;

  constructor() {
    const { body, dome, face, straps } = this;
    dome.castShadow = true;
    // His head's middle goes on the dome, looking back at the camera.
    const holder = new Group();
    face.root.updateMatrixWorld(true);
    face.root.position.copy(face.jointPosition('head', _at)).multiplyScalar(-1);
    holder.add(face.root);
    holder.scale.set(FACE_SIZE, FACE_SIZE, FACE_DEEP);
    holder.rotation.set(FACE_LEAN, Math.PI, 0, 'YXZ');
    holder.position.set(0, FACE_UP, FACE_OUT);
    body.add(dome, holder);
    this.root.add(body, straps[0].mesh, straps[1].mesh);
    this.root.visible = false;
  }

  get shown(): boolean { return this.open > 0.35; }

  /** `at`: J's middle; `back`: where he holds F. */
  update(dt: number, at: Readonly<Vector3>, back: Readonly<Vector3>, yaw: number): void {
    const { body, root, speed, straps } = this;
    root.visible = this.open > 0.02;
    if (!root.visible) {
      this.wasOpen = false;
      return;
    }
    this.time += dt;
    if (this.wasOpen && dt > 0) {
      _at.subVectors(at, this.last).divideScalar(dt);
      for (const axis of ['x', 'z'] as const) speed[axis] = damp(speed[axis], MathUtils.clamp(_at[axis], -12, 12), 5, dt);
    } else speed.set(0, 0, 0);
    this.wasOpen = true;
    this.last.copy(at);
    const s = Math.sin(yaw), c = Math.cos(yaw);
    const ahead = -s * speed.x - c * speed.z, right = c * speed.x - s * speed.z;
    body.position.copy(at).y -= 0.25 * SIZE;
    body.rotation.set(-LEAN * ahead + ROCK * Math.sin(this.time * 2.1), yaw, -LEAN * right + ROCK * Math.sin(this.time * 1.5), 'YXZ');
    // It pops open wider than it stays, and breathes.
    const pop = this.open + 0.35 * Math.sin(Math.PI * this.open);
    const breath = 0.025 * Math.sin(this.time * 4.4);
    body.scale.set(pop * (1 + breath), this.open * (1 - breath) + 0.0001, pop * (1 + breath));
    body.updateMatrixWorld(true);
    for (let i = 0; i < 2; i++) {
      const side = i ? 1 : -1, { curve, mesh } = straps[i]!;
      mesh.visible = true;
      curve.v0.set(side * STRAP * RADIUS, 0.3 * SIZE, 0).applyMatrix4(body.matrixWorld);
      _back.copy(back);
      _back.x += c * side * 0.16;
      _back.z -= s * side * 0.16;
      curve.v3.copy(_back);
      curve.v1.copy(curve.v0).y -= 0.55 * SIZE;
      curve.v2.lerpVectors(curve.v0, curve.v3, 0.75).y += 0.25 * SIZE;
      straps[i]!.update(0.09 * SIZE, 0.075 * SIZE);
    }
  }

  dispose(): void {
    this.dome.geometry.dispose();
    this.dome.material.dispose();
    this.face.dispose();
    for (const strap of this.straps) strap.dispose();
    this.root.removeFromParent();
  }
}
