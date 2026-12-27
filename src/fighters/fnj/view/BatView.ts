// A big wooden baseball bat for J's demon-pair attack: twirled, cocked, and swung through (§9.3).
import { BufferAttribute, Color, CylinderGeometry, MathUtils, Mesh, MeshStandardMaterial, Vector3 } from 'three';
import { mergeGeometries } from 'three/addons/utils/BufferGeometryUtils.js';

const UP = new Vector3(0, 1, 0);
const _flat = new Vector3();
const _dir = new Vector3();
/** Shares of the time to contact, as in the sim's defaults. */
const TWIRL = 0.48;
const LIFT = 0.77;
const LONGEST = 5;
const SHORTEST = 1.6;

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
  private time = Infinity;
  private contact = 1;
  private duration = 0;

  constructor() {
    this.mesh.visible = false;
    this.mesh.castShadow = true;
  }

  /** A point along it, for the arm that swings it. */
  readonly end = new Vector3();

  start(duration: number, contact: number, x: number, y: number, z: number): void {
    this.time = 0;
    this.duration = duration;
    this.contact = duration * contact;
    this.target.set(x, y, z);
  }

  stop(): void { this.time = Infinity; }

  update(dt: number, hand: Readonly<Vector3>): void {
    this.time += dt;
    this.mesh.visible = this.time < this.duration;
    if (!this.mesh.visible) return;
    const t = this.time / this.contact;
    const after = Math.max(0, (this.time - this.contact) / (this.duration - this.contact));
    _flat.subVectors(this.target, hand);
    const length = MathUtils.clamp(_flat.length() * 1.1, SHORTEST, LONGEST);
    _flat.setY(0).normalize();
    // Angle round him from the target: cocked behind, level on contact, and on round.
    const swing = MathUtils.smoothstep(t, LIFT, 1);
    const angle = t < TWIRL ? -2.4 - 4 * Math.PI * (1 - t / TWIRL) : t < 1 ? -2.4 * (1 - swing) : 2.2 * (1 - (1 - after) ** 2);
    const lift = t < 1 ? 0.9 * (1 - swing) : 0.5 * after;
    _dir.copy(_flat).applyAxisAngle(UP, -angle).multiplyScalar(Math.cos(lift)).addScaledVector(UP, Math.sin(lift));
    this.mesh.quaternion.setFromUnitVectors(UP, _dir);
    this.mesh.position.copy(hand);
    this.end.copy(hand).addScaledVector(_dir, 1.5);
    const grow = MathUtils.smoothstep(t, 0, TWIRL) * (1 - MathUtils.smoothstep(after, 0.6, 1));
    this.mesh.scale.setScalar(Math.max(1e-3, length * grow));
  }

  dispose(): void {
    this.mesh.removeFromParent();
    this.mesh.geometry.dispose();
    this.mesh.material.dispose();
  }
}
