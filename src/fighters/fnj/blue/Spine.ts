// Blue J's long body (§14): a chain of eight-sided blocks along a curve, fat at the belly and tapering
// to a pointed tail, with ice spikes down his back. Render only.
import {
  Color, ConeGeometry, CubicBezierCurve3, Group, InstancedMesh, MathUtils, Matrix4, MeshStandardMaterial,
  ExtrudeGeometry, Quaternion, Shape, Vector3,
} from 'three';
import { COBALT } from '../view/look';

const BLOCKS = 12;
const DEEP = 0x1a6ac0;
/** Their width at the belly and the tail (model size), and how flat they are. */
const WIDE = 1.12;
const THIN = 0.17;
const FLAT = 0.92;
/** How much of a block's corner is cut off. */
const CUT = 0.27;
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

/** A square with its corners cut, one unit long about the middle. */
function block(): ExtrudeGeometry {
  const h = 0.5, c = h - CUT, shape = new Shape();
  shape.moveTo(-c, -h).lineTo(c, -h).lineTo(h, -c).lineTo(h, c).lineTo(c, h).lineTo(-c, h).lineTo(-h, c).lineTo(-h, -c);
  return new ExtrudeGeometry(shape, { depth: 1, bevelEnabled: false }).translate(0, 0, -0.5) as ExtrudeGeometry;
}

/** A pear that thins to a tail. */
const pear = (t: number): number => t < 0.3
  ? MathUtils.lerp(0.9, 1, MathUtils.smoothstep(t, 0, 0.3)) * WIDE
  : MathUtils.lerp(WIDE, THIN, MathUtils.smoothstep(t, 0.26, 1) ** 1.15);

export class Spine {
  readonly root = new Group();
  /** Set its four points, then call `update`. */
  readonly curve = new CubicBezierCurve3();
  private readonly blocks = new InstancedMesh(block(), new MeshStandardMaterial({ roughness: 0.62, flatShading: true }), BLOCKS);
  // Four-sided, like everything else about him.
  private readonly spike = new ConeGeometry(0.5, 1, 4).rotateY(Math.PI / 4);
  private readonly fins = new InstancedMesh(this.spike, new MeshStandardMaterial({ color: 0xc4e6fb, roughness: 0.35, emissive: 0x58a9ea, emissiveIntensity: 0.25, flatShading: true }), BLOCKS);
  private readonly tip = new InstancedMesh(this.spike, new MeshStandardMaterial({ color: DEEP, roughness: 0.5, flatShading: true }), 1);

  constructor() {
    const color = new Color();
    for (let i = 0; i < BLOCKS; i++) this.blocks.setColorAt(i, color.setHex(i % 2 ? DEEP : COBALT));
    for (const mesh of [this.blocks, this.fins, this.tip]) {
      mesh.frustumCulled = false;
      mesh.castShadow = true;
      this.root.add(mesh);
    }
  }

  /** `top`: which way his back faces. `size`: metres for one of the model's. `club`: how far his tail has swollen, 0..1. */
  update(top: Readonly<Vector3>, size: number, club: number): void {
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
      const wide = size * (pear(t) + 1.15 * club * MathUtils.smoothstep(t, 0.45, 0.95));
      _turn.setFromRotationMatrix(_matrix.makeBasis(_x, _y, _z));
      _a.add(_b).multiplyScalar(0.5);
      blocks.setMatrixAt(i, _matrix.compose(_a, _turn, _scale.set(wide, wide * FLAT, long * OVERLAP)));
      // On every other one a spike, leaning back.
      const tall = i % 2 ? 0 : size * MathUtils.lerp(0.72, 0.3, t);
      _b.copy(_y).addScaledVector(_z, 0.55).normalize();
      _a.addScaledVector(_y, wide * FLAT / 2 + tall * 0.32);
      fins.setMatrixAt(i, _matrix.compose(_a, _turn.setFromUnitVectors(UP, _b), _scale.set(tall * 0.42, tall, tall * 0.42)));
    }
    // It ends in a point.
    const end = size * (THIN + 1.15 * club);
    curve.getPoint(1, _a).addScaledVector(_z, 0.3 * size);
    tip.setMatrixAt(0, _matrix.compose(_a, _turn.setFromUnitVectors(UP, _z), _scale.set(1.35 * end, 0.75 * size, 1.35 * end)));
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
