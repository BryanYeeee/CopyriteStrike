// J's big wooden baseball bat (§9.3): twirled, cocked behind his right shoulder, then swung level all
// the way round him, with a trail.
import { BufferAttribute, Color, CylinderGeometry, MathUtils, Mesh, MeshStandardMaterial, Vector3 } from 'three';
import { mergeGeometries } from 'three/addons/utils/BufferGeometryUtils.js';
import { SwordTrail } from '../../../presentation/SwordTrail';
import { SHOULDER_HEIGHT } from '../combo/targeting';

const UP = new Vector3(0, 1, 0);
const _flat = new Vector3();
/** Shares of the time to contact: the twirl ends, and the swing starts. */
const TWIRL = 0.42;
const SWING = 0.68;
/** Swung by hand, the twirl is already over. */
const SWING_BY_HAND = 0.35;
/** Round him from the target, to his right (-): cocked, and where the follow-through ends (rad). */
const COCKED = -2.7;
const PAST = 3.5;
/** Radians a second while it is kept twirling. */
const SPIN = 17;
const LONGEST = 5;
const SHORTEST = 1.6;
const IDLE_LENGTH = 2;
const GROW = 0.1;

/** One metre long, handle at the origin, along +Y. */
function build() {
  const parts = ([
    [0.05, 0.05, 0.03, 0.015, 0x6b3f1d], [0.026, 0.024, 0.3, 0.18, 0x2c2c33],
    [0.07, 0.026, 0.3, 0.48, 0xd9a15c], [0.082, 0.07, 0.34, 0.8, 0xd9a15c], [0.05, 0.082, 0.03, 0.985, 0xc48b48],
  ] as const).map(([top, bottom, height, y, color]) => {
    const part = new CylinderGeometry(top, bottom, height, 10).translate(0, y, 0);
    const rgb = new Color(color);
    const colors = new Float32Array(part.getAttribute('position').count * 3);
    for (let i = 0; i < colors.length; i += 3) rgb.toArray(colors, i);
    return part.setAttribute('color', new BufferAttribute(colors, 3));
  });
  const geometry = mergeGeometries(parts);
  for (const part of parts) part.dispose();
  return geometry;
}

export class BatView {
  readonly mesh = new Mesh(build(), new MeshStandardMaterial({ vertexColors: true, roughness: 0.7 }));
  private readonly target = new Vector3();
  readonly trail = new SwordTrail();
  private twirl = TWIRL;
  private swing = SWING;
  /** Twirled for as long as he likes. */
  private idle = false;
  private grown = 0;
  private angle = 0;
  private lift = 0;
  private length = 1;
  private time = Infinity;
  private contact = 1;
  private duration = 0;

  constructor() {
    this.trail.setColor(0xffd9a0);
    this.mesh.visible = false;
    this.mesh.castShadow = true;
  }

  /** Which way it points, for the arms that swing it. */
  readonly way = new Vector3(0, 1, 0);

  /** Keeps it twirling until `start`. */
  hold(): void {
    this.idle = true;
    this.time = this.grown = 0;
  }

  start(duration: number, contact: number, x: number, y: number, z: number): void {
    this.twirl = this.idle ? 0 : TWIRL;
    this.swing = this.idle ? SWING_BY_HAND : SWING;
    if (!this.idle) this.grown = 0;
    this.idle = false;
    this.time = 0;
    this.duration = duration;
    this.contact = duration * contact;
    this.target.set(x, y, z);
  }

  stop(): void {
    this.time = Infinity;
    this.idle = false;
  }

  /** Before his pose: where it points. `feet`, `yaw`: his. */
  update(dt: number, feet: Readonly<Vector3>, yaw: number): void {
    this.time += dt;
    this.mesh.visible = this.idle || this.time < this.duration;
    if (!this.mesh.visible) return;
    this.grown = Math.min(1, this.grown + dt / GROW);
    if (this.idle) {
      this.angle = COCKED + 0.5 * Math.sin(SPIN * 0.5 * this.time);
      this.lift = 1.1 + 0.35 * Math.cos(SPIN * this.time);
      this.length = IDLE_LENGTH;
      _flat.set(-Math.sin(yaw), 0, -Math.cos(yaw));
    } else this.sweep(feet);
    // + is to his left, so it comes round from his right.
    this.way.copy(_flat).applyAxisAngle(UP, this.angle).multiplyScalar(Math.cos(this.lift)).addScaledVector(UP, Math.sin(this.lift));
  }

  private sweep(feet: Readonly<Vector3>): void {
    const { twirl, swing } = this;
    const t = this.time / this.contact;
    const after = Math.max(0, (this.time - this.contact) / (this.duration - this.contact));
    _flat.subVectors(this.target, feet);
    const above = _flat.y - SHOULDER_HEIGHT;
    const tilt = MathUtils.clamp(Math.atan2(above, _flat.setY(0).length()), 0, 0.8);
    this.length = MathUtils.clamp(_flat.length(), SHORTEST, LONGEST);
    _flat.normalize();
    const wound = MathUtils.smoothstep(t, twirl, swing);
    if (t < twirl) {
      this.angle = COCKED - 4 * Math.PI * (1 - t / twirl);
      this.lift = 0.8;
    } else if (t < 1) {
      // Level well before it gets there, and fastest as it does.
      const k = Math.max(0, (t - swing) / (1 - swing));
      this.angle = COCKED * (1 - k ** 1.7);
      this.lift = t < swing ? MathUtils.lerp(0.8, 0.45, wound) : 0.45 * Math.max(0, 1 - 2.5 * k);
    } else {
      this.angle = PAST * (1 - (1 - Math.min(1, after / 0.8)) ** 2.4);
      this.lift = 0.3 * after;
    }
    this.lift += tilt * Math.max(0, Math.cos(this.angle)); // the whole arc leans up at them
    if (after > 0.75) this.grown = Math.min(this.grown, (1 - after) / 0.25);
  }

  /** After his pose: in his hand. */
  place(dt: number, hand: Readonly<Vector3>): void {
    const t = this.time / this.contact;
    if (this.mesh.visible) {
      this.mesh.quaternion.setFromUnitVectors(UP, this.way);
      this.mesh.position.copy(hand);
      this.mesh.scale.setScalar(Math.max(1e-3, this.length * this.grown));
    }
    const cutting = this.mesh.visible && !this.idle && t > this.swing && this.time < this.contact + 0.45 * (this.duration - this.contact);
    this.trail.update(dt, cutting, this.mesh, this.length);
  }

  dispose(): void {
    this.trail.dispose();
    this.mesh.removeFromParent();
    this.mesh.geometry.dispose();
    this.mesh.material.dispose();
  }
}
