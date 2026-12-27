// Blue J's long body (§14): a chain of blocks along a curve, tapering to a spike, with a fin on each.
// Render only.
import {
  BoxGeometry, Color, ConeGeometry, CubicBezierCurve3, Group, InstancedMesh, MathUtils, Matrix4, MeshStandardMaterial,
  Quaternion, Vector3,
} from 'three';

const BLOCKS = 9;
const COBALT = 0x114bc9, DEEP = 0x0b37a0;
/** Their width at the chest and the tail (model size), and how flat they are. */
const WIDE = 0.8;
const THIN = 0.2;
const FLAT = 0.86;
/** They overlap this much, so no bend opens a gap. */
const OVERLAP = 1.22;
const UP = new Vector3(0, 1, 0);
const _a = new Vector3();
const _b = new Vector3();
const _x = new Vector3();
const _y = new Vector3();
const _z = new Vector3();
const _scale = new Vector3();
const _turn = new Quaternion();
const _matrix = new Matrix4();

export class Spine {
  readonly root = new Group();
  /** Set its four points, then call `update`. */
  readonly curve = new CubicBezierCurve3();
  private readonly blocks = new InstancedMesh(new BoxGeometry(1, 1, 1), new MeshStandardMaterial({ roughness: 0.62, flatShading: true }), BLOCKS);
  // Four-sided, like everything else about him.
  private readonly spike = new ConeGeometry(0.5, 1, 4).rotateY(Math.PI / 4);
  private readonly fins = new InstancedMesh(this.spike, new MeshStandardMaterial({ color: 0xbfe6ff, roughness: 0.5, flatShading: true }), BLOCKS);
  private readonly tip = new InstancedMesh(this.spike, new MeshStandardMaterial({ color: 0x2477f6, roughness: 0.5, flatShading: true }), 1);

  constructor() {
    const color = new Color();
    for (let i = 0; i < BLOCKS; i++) this.blocks.setColorAt(i, color.setHex(i % 2 ? DEEP : COBALT));
    for (const mesh of [this.blocks, this.fins, this.tip]) {
      mesh.frustumCulled = false;
      mesh.castShadow = true;
      this.root.add(mesh);
    }
  }

  /** `top`: which way his back faces. `size`: metres for one of the model's. */
  update(top: Readonly<Vector3>, size: number): void {
    const { blocks, curve, fins, tip } = this;
    for (let i = 0; i < BLOCKS; i++) {
      const t = i / BLOCKS;
      curve.getPoint(t, _a);
      curve.getPoint((i + 1) / BLOCKS, _b);
      _z.subVectors(_b, _a);
      const long = _z.length();
      _z.divideScalar(long || 1);
      _x.crossVectors(top, _z).normalize();
      _y.crossVectors(_z, _x);
      const wide = size * MathUtils.lerp(WIDE, THIN, t);
      _turn.setFromRotationMatrix(_matrix.makeBasis(_x, _y, _z));
      _a.add(_b).multiplyScalar(0.5);
      blocks.setMatrixAt(i, _matrix.compose(_a, _turn, _scale.set(wide, wide * FLAT, long * OVERLAP)));
      // A fin on top, leaning back.
      const tall = size * MathUtils.lerp(0.5, 0.24, t);
      _b.copy(_y).addScaledVector(_z, 0.55).normalize();
      _a.addScaledVector(_y, wide * FLAT / 2 + tall * 0.32);
      fins.setMatrixAt(i, _matrix.compose(_a, _turn.setFromUnitVectors(UP, _b), _scale.set(tall * 0.45, tall, tall * 0.45)));
    }
    // An arrowhead on the end.
    curve.getPoint(1, _a).addScaledVector(_z, 0.3 * size);
    tip.setMatrixAt(0, _matrix.compose(_a, _turn.setFromUnitVectors(UP, _z), _scale.set(0.62 * size, 0.85 * size, 0.62 * size)));
    blocks.instanceMatrix.needsUpdate = fins.instanceMatrix.needsUpdate = tip.instanceMatrix.needsUpdate = true;
  }

  dispose(): void {
    this.root.removeFromParent();
    this.spike.dispose();
    this.blocks.geometry.dispose();
    for (const mesh of [this.blocks, this.fins, this.tip]) {
      (mesh.material as MeshStandardMaterial).dispose();
      mesh.dispose();
    }
  }
}
