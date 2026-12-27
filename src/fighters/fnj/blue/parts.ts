// Blue J's wings and teeth (§14). Render only.
import {
  BoxGeometry, BufferAttribute, CatmullRomCurve3, Color, DoubleSide, Group, Mesh, MeshStandardMaterial, Shape, ShapeGeometry, TubeGeometry, Vector3,
  type Material,
} from 'three';
import { AZURE, COBALT } from './body';

/** The points between the scallops of a wing's lower edge, from the tip in to his back. */
const TIPS = [[0.6, 0.05], [0.53, -0.1], [0.39, -0.12], [0.24, -0.21]] as const;
const WRIST = [0.13, 0.33] as const;

/** A small bat's wing standing out from his back, as in the picture: it turns about its root. */
export class Wing {
  readonly root = new Group();

  constructor(side: 1 | -1) {
    const shape = new Shape();
    shape.moveTo(0, 0).quadraticCurveTo(0.02, 0.24, ...WRIST).bezierCurveTo(0.3, 0.36, 0.5, 0.24, ...TIPS[0]);
    for (let i = 1; i < TIPS.length; i++) {
      const [x, y] = TIPS[i]!, [u, v] = TIPS[i - 1]!;
      shape.quadraticCurveTo((x + u) / 2 - 0.02, (y + v) / 2 + 0.09, x, y);
    }
    shape.quadraticCurveTo(0.12, -0.04, 0, -0.06);
    const skin = new ShapeGeometry(shape, 3), at = skin.getAttribute('position');
    // His blue along the top, paler toward the edge.
    const colors = new Float32Array(at.count * 3), top = new Color(COBALT), edge = new Color(AZURE).lerp(new Color(0xffffff), 0.3), mix = new Color();
    for (let i = 0; i < at.count; i++) mix.lerpColors(edge, top, Math.min(1, Math.max(0, (at.getY(i) + 0.12) / 0.4))).toArray(colors, i * 3);
    skin.setAttribute('color', new BufferAttribute(colors, 3));
    this.root.add(new Mesh(skin, new MeshStandardMaterial({ vertexColors: true, roughness: 0.55, side: DoubleSide, emissive: AZURE, emissiveIntensity: 0.25 })));
    const bone = new MeshStandardMaterial({ color: 0x1a5fae, roughness: 0.5, flatShading: true });
    const rod = (thick: number, ...points: (readonly [number, number])[]): void => {
      const curve = new CatmullRomCurve3(points.map(([x, y]) => new Vector3(x, y, 0)));
      this.root.add(new Mesh(new TubeGeometry(curve, 5, thick, 4), bone));
    };
    rod(0.022, [0, -0.03], [0.04, 0.17], WRIST);
    rod(0.017, WRIST, [0.32, 0.31], [0.5, 0.19], TIPS[0]);
    for (const [x, y] of TIPS.slice(1)) rod(0.011, WRIST, [(WRIST[0] + x) / 2 + 0.05, (WRIST[1] + y) / 2 + 0.04], [x, y]);
    this.root.children.forEach((o) => { o.castShadow = true; });
    this.root.scale.x = side;
    this.root.name = 'wing';
  }

  dispose(): void { clear(this.root); }
}

/** A mouthful of teeth from ear to ear, for the bite. */
export function grin(): Group {
  const group = new Group();
  const dark = new Mesh(new BoxGeometry(0.56, 0.17, 0.06), new MeshStandardMaterial({ color: 0x03112d, roughness: 0.5 }));
  const white = new MeshStandardMaterial({ color: 0xffffff, roughness: 0.35, emissive: 0xffffff, emissiveIntensity: 0.15 });
  const tooth = new BoxGeometry(0.058, 0.055, 0.03);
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
    (o.material as Material).dispose();
  });
}
