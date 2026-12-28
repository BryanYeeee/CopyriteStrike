// A tapered tube along a cubic curve, rewritten in place every frame (docs/characters/f-and-j.md §3).
import { BufferAttribute, BufferGeometry, CubicBezierCurve3, Mesh, MeshStandardMaterial, Vector3 } from 'three';

const RINGS = 20;
const _at = new Vector3();
const _along = new Vector3();
const _side = new Vector3();
const _up = new Vector3();
const _normal = new Vector3();
const UP = new Vector3(0, 1, 0);
const X = new Vector3(1, 0, 0);

export class Tendril {
  /** Set its four points, then call `update`. */
  readonly curve = new CubicBezierCurve3();
  readonly mesh: Mesh<BufferGeometry, MeshStandardMaterial>;
  private readonly positions: BufferAttribute;
  private readonly normals: BufferAttribute;
  private readonly radii = new Float32Array(RINGS);

  constructor(color: number, private readonly sides = 6) {
    this.positions = new BufferAttribute(new Float32Array(RINGS * sides * 3), 3);
    this.normals = new BufferAttribute(new Float32Array(RINGS * sides * 3), 3);
    const geometry = new BufferGeometry();
    geometry.setAttribute('position', this.positions);
    geometry.setAttribute('normal', this.normals);
    const index: number[] = [];
    for (let r = 0; r < RINGS - 1; r++) {
      for (let s = 0; s < sides; s++) {
        const a = r * sides + s, b = r * sides + (s + 1) % sides;
        index.push(a, b, a + sides, b, b + sides, a + sides);
      }
    }
    geometry.setIndex(index);
    this.mesh = new Mesh(geometry, new MeshStandardMaterial({ color, roughness: 0.6 }));
    this.mesh.frustumCulled = this.mesh.visible = false;
    this.mesh.castShadow = true;
  }

  /** Radii at the start and the end (m). */
  update(from: number, to: number): void {
    for (let r = 0; r < RINGS; r++) this.radii[r] = from + (to - from) * r / (RINGS - 1);
    this.draw(false);
  }

  /** A shaped tube: `profile` gives the share of `radius` at 0..1 along it. */
  fatten(radius: number, profile: (t: number) => number): void {
    for (let r = 0; r < RINGS; r++) this.radii[r] = radius * profile(r / (RINGS - 1));
    this.draw(true);
  }

  /** `round`: light follows the swell as well as the tube. */
  private draw(round: boolean): void {
    const { radii, sides } = this;
    const length = round ? this.curve.v0.distanceTo(this.curve.v3) || 1 : 1;
    for (let r = 0; r < RINGS; r++) {
      const t = r / (RINGS - 1);
      this.curve.getPoint(t, _at);
      tangent(this.curve, t, _along);
      _side.crossVectors(Math.abs(_along.y) > 0.95 ? X : UP, _along).normalize();
      _up.crossVectors(_along, _side);
      const radius = radii[r]!;
      const slope = round ? (radii[Math.min(RINGS - 1, r + 1)]! - radii[Math.max(0, r - 1)]!) * (RINGS - 1) / (2 * length) : 0;
      const flat = Math.hypot(1, slope);
      for (let s = 0; s < sides; s++) {
        const angle = 2 * Math.PI * s / sides;
        _normal.copy(_side).multiplyScalar(Math.cos(angle)).addScaledVector(_up, Math.sin(angle));
        const i = r * sides + s;
        this.normals.setXYZ(i, (_normal.x - _along.x * slope) / flat, (_normal.y - _along.y * slope) / flat, (_normal.z - _along.z * slope) / flat);
        this.positions.setXYZ(i, _at.x + _normal.x * radius, _at.y + _normal.y * radius, _at.z + _normal.z * radius);
      }
    }
    this.positions.needsUpdate = this.normals.needsUpdate = true;
  }

  dispose(): void {
    this.mesh.removeFromParent();
    this.mesh.geometry.dispose();
    this.mesh.material.dispose();
  }
}

/** The curve's direction. (three's own `getTangent` allocates.) */
function tangent({ v0, v1, v2, v3 }: CubicBezierCurve3, t: number, out: Vector3): void {
  const u = 1 - t;
  const a = u * u, b = 2 * u * t, c = t * t;
  out.set(
    a * (v1.x - v0.x) + b * (v2.x - v1.x) + c * (v3.x - v2.x),
    a * (v1.y - v0.y) + b * (v2.y - v1.y) + c * (v3.y - v2.y),
    a * (v1.z - v0.z) + b * (v2.z - v1.z) + c * (v3.z - v2.z),
  );
  if (out.lengthSq() < 1e-10) out.subVectors(v3, v0);
  if (out.lengthSq() < 1e-10) out.set(0, 0, -1);
  out.normalize();
}
