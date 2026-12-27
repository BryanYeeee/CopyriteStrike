// Blue J's wings and grin, added to his own rig (§14). Render only.
import { BoxGeometry, BufferGeometry, DoubleSide, Group, Mesh, MeshStandardMaterial, Shape, ShapeGeometry } from 'three';

const BONE = 0.09;

function panel(points: readonly (readonly [number, number])[], side: number): BufferGeometry {
  const shape = new Shape();
  points.forEach(([x, y], i) => (i ? shape.lineTo(x, y) : shape.moveTo(x, y)));
  // Flat over his back: +Y of the drawing is ahead.
  return new ShapeGeometry(shape).rotateX(-Math.PI / 2).scale(side, 1, 1);
}

/** A bat's wing in two straight-edged panels with bones: `inner` turns at the shoulder, `outer` at the wrist. */
export class Wing {
  readonly inner = new Group();
  readonly outer = new Group();

  constructor(private readonly side: 1 | -1) {
    const skin = new MeshStandardMaterial({ color: 0x0b2a78, roughness: 0.7, side: DoubleSide, flatShading: true });
    const bone = new MeshStandardMaterial({ color: 0x2477f6, roughness: 0.6, flatShading: true });
    const wrist = 1.15;
    this.inner.add(new Mesh(panel([[0, 0.3], [wrist, 0.7], [wrist, -0.75], [0.72, -0.4], [0, -0.62]], side), skin), this.outer);
    this.outer.position.set(side * wrist, 0, 0);
    this.outer.add(new Mesh(panel([[0, 0.7], [1.35, 0.1], [1.75, -0.7], [1.05, -0.45], [0.8, -1], [0.4, -0.5], [0, -0.75]], side), skin));
    this.bone(this.inner, bone, [0, 0.3], [wrist, 0.7], 1.25);
    this.bone(this.outer, bone, [0, 0.7], [1.35, 0.1], 1);
    this.bone(this.outer, bone, [1.35, 0.1], [1.75, -0.7], 0.75);
    this.bone(this.outer, bone, [0, 0.7], [0.8, -1], 0.7);
    this.bone(this.inner, bone, [wrist, 0.7], [wrist + 0.05, 1], 1);
    this.inner.traverse((o) => { o.castShadow = true; });
  }

  private bone(to: Group, material: MeshStandardMaterial, [x, y]: readonly [number, number], [u, v]: readonly [number, number], thick: number): void {
    const mesh = new Mesh(new BoxGeometry(BONE * thick, BONE * thick, Math.hypot(u - x, v - y) + BONE), material);
    mesh.position.set(this.side * (x + u) / 2, 0, -(y + v) / 2);
    mesh.rotation.y = Math.atan2(this.side * (u - x), -(v - y));
    to.add(mesh);
  }

  dispose(): void { clear(this.inner); }
}

/** A grin from ear to ear. */
export function grin(): Group {
  const group = new Group();
  const dark = new Mesh(new BoxGeometry(0.56, 0.17, 0.06), new MeshStandardMaterial({ color: 0x03112d, roughness: 0.5 }));
  const white = new MeshStandardMaterial({ color: 0xffffff, roughness: 0.35, emissive: 0xffffff, emissiveIntensity: 0.15 });
  const tooth = new BoxGeometry(0.07, 0.055, 0.03);
  group.add(dark);
  for (const row of [1, -1]) {
    for (let i = 0; i < 7; i++) {
      const mesh = new Mesh(tooth, white);
      mesh.position.set((i - 3) * 0.076, row * 0.044, -0.03);
      group.add(mesh);
    }
  }
  return group;
}

/** Frees everything under `root`. */
export function clear(root: Group): void {
  root.traverse((o) => {
    if (!(o instanceof Mesh)) return;
    o.geometry.dispose();
    (o.material as MeshStandardMaterial).dispose();
  });
}
