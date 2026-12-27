// J's hand as a morningstar on a stretched arm (§9.1): whirling round him, or flung out and back.
import { BufferAttribute, type BufferGeometry, Color, ConeGeometry, IcosahedronGeometry, MathUtils, Mesh, MeshStandardMaterial, Quaternion, Vector3 } from 'three';
import { mergeGeometries } from 'three/addons/utils/BufferGeometryUtils.js';
import { SIZE } from '../duo/formation';
import { flare } from './Sleeve';
import { Tendril } from './Tendril';

const UP = new Vector3(0, 1, 0);
const SPIKES = 18;
const RADIUS = 0.34 * SIZE;
/** Where it whirls: how far out, and turns per second. */
const ORBIT = 2;
const SPIN = 2 * Math.PI * 1.4;
/** Its size while it only whirls: full size means it is coming. */
const QUIET = 0.68;
const GROW = 0.14;
const HEIGHT = 0.75 * SIZE;
const _spot = new Vector3();
const _way = new Vector3();

function build() {
  const parts: BufferGeometry[] = [paint(new IcosahedronGeometry(RADIUS, 1), 0xffb81f)];
  const turn = new Quaternion();
  for (let i = 0; i < SPIKES; i++) {
    // Evenly over the sphere, along a golden spiral.
    const y = 1 - 2 * (i + 0.5) / SPIKES, r = Math.sqrt(1 - y * y), angle = i * 2.39996;
    _way.set(Math.cos(angle) * r, y, Math.sin(angle) * r);
    const spike = new ConeGeometry(0.28 * RADIUS, 0.75 * RADIUS, 5).toNonIndexed();
    spike.translate(0, 1.25 * RADIUS, 0).applyQuaternion(turn.setFromUnitVectors(UP, _way));
    parts.push(paint(spike, 0xfff0b8));
  }
  const geometry = mergeGeometries(parts);
  for (const part of parts) part.dispose();
  return geometry;
}

function paint(part: BufferGeometry, color: number): BufferGeometry {
  const rgb = new Color(color);
  const colors = new Float32Array(part.getAttribute('position').count * 3);
  for (let i = 0; i < colors.length; i += 3) rgb.toArray(colors, i);
  part.setAttribute('color', new BufferAttribute(colors, 3));
  return part;
}

/** His arm to it: slim, then swelling into it. */
const rope = (t: number): number => 0.17 + 0.83 * flare(t) ** 1.6;

export class BallView {
  readonly mesh = new Mesh(build(), new MeshStandardMaterial({ vertexColors: true, roughness: 0.55 }));
  private readonly arm = new Tendril(0xffb81f);
  readonly armMesh = this.arm.mesh;
  private orbiting = false;
  private size = 0;
  private angle = 0;
  private tight = 0;
  private loud = 0;
  private spinning = false;
  private growing = 1;
  private full = 0;
  private winding = 0;
  private time = Infinity;
  private contact = 0;
  private duration = 0;
  private readonly from = new Vector3();
  private readonly target = new Vector3();

  constructor() {
    this.mesh.visible = false;
    this.mesh.castShadow = true;
  }

  get position(): Readonly<Vector3> { return this.mesh.position; }
  get shown(): boolean { return this.mesh.visible; }

  orbit(on: boolean): void { this.orbiting = on; }

  /** By hand (§10): it grows to full size over `grow`, whirling faster, until it is thrown. */
  spin(grow: number): void {
    this.spinning = true;
    this.growing = Math.max(grow, 1e-3);
    this.full = 0;
  }

  /** The whirl closes in and speeds up: something is coming. */
  wind(duration: number): void { this.winding = duration; }

  fling(duration: number, contact: number, x: number, y: number, z: number): void {
    this.spinning = false;
    this.winding = this.time = 0;
    this.duration = duration;
    this.contact = duration * contact;
    this.from.copy(this.mesh.position);
    this.target.set(x, y, z);
  }

  stop(): void {
    this.orbiting = this.spinning = false;
    this.winding = 0;
    this.time = Infinity;
  }

  update(dt: number, feet: Readonly<Vector3>, hand: Readonly<Vector3>): void {
    this.time += dt;
    this.winding = Math.max(0, this.winding - dt);
    const flung = this.time < this.duration;
    if (this.spinning) this.full = Math.min(1, this.full + dt / this.growing);
    const out = this.orbiting || this.spinning || this.winding > 0 || flung;
    this.size = MathUtils.clamp(this.size + (out ? dt : -dt) / GROW, 0, 1);
    this.mesh.visible = this.armMesh.visible = this.size > 0;
    if (!this.mesh.visible) return;
    const share = 1 - Math.exp(-14 * dt);
    this.tight += ((this.winding > 0 ? 1 : 0) - this.tight) * share;
    this.loud += ((this.winding > 0 || flung ? 1 : 0) - this.loud) * share;
    if (this.spinning) this.loud = this.full;
    this.angle += SPIN * (1 + 1.6 * this.tight + (this.spinning ? 1.2 * this.full : 0)) * dt;
    const reach = ORBIT * (1 - 0.5 * this.tight) * this.size;
    const { position } = this.mesh;
    position.set(
      feet.x + Math.cos(this.angle) * reach, feet.y + HEIGHT + 0.12 * Math.sin(2 * this.angle), feet.z + Math.sin(this.angle) * reach,
    );
    if (flung) {
      _spot.copy(position);
      if (this.time < this.contact) position.lerpVectors(this.from, this.target, this.time / this.contact);
      else position.lerpVectors(this.target, _spot, (this.time - this.contact) / (this.duration - this.contact));
    }
    this.mesh.scale.setScalar(this.size * MathUtils.lerp(QUIET, 1.25, this.loud));
    this.mesh.rotation.set(this.angle * 1.3, this.angle, 0);
    this.reach(hand, position, flung);
  }

  /** The arm: bowed by the whirl, taut when flung. */
  private reach(hand: Readonly<Vector3>, ball: Readonly<Vector3>, taut: boolean): void {
    const { v0, v1, v2, v3 } = this.arm.curve;
    v0.copy(hand);
    v3.copy(ball);
    _way.subVectors(ball, hand);
    const bow = taut ? 0 : 0.28;
    _spot.set(_way.z, 0, -_way.x).multiplyScalar(bow);
    v1.copy(hand).addScaledVector(_way, 0.33).add(_spot);
    v2.copy(hand).addScaledVector(_way, 0.67).add(_spot);
    this.arm.fatten(0.42 * SIZE * this.size, rope);
  }

  dispose(): void {
    this.arm.dispose();
    this.mesh.removeFromParent();
    this.mesh.geometry.dispose();
    this.mesh.material.dispose();
  }
}
