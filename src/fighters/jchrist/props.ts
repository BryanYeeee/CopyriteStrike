// The book, the flask and the chest strap (docs/characters/j-christ.md §5, §11): models only. Where
// they are is `presentation/Prop.ts`'s business; what they do is each ability's.
import * as THREE from 'three';
import { Prop } from '../../presentation/Prop';

const box = (
  size: [number, number, number], color: number, at: [number, number, number],
  emissive = 0,
): THREE.Mesh => {
  const mesh = new THREE.Mesh(
    new THREE.BoxGeometry(...size),
    new THREE.MeshStandardMaterial({
      color, roughness: 0.6, emissive: emissive ? color : 0x000000, emissiveIntensity: emissive,
    }),
  );
  mesh.position.set(...at);
  mesh.castShadow = true;
  return mesh;
};

/** The book opens by swinging its front cover and pages round the spine, and flutters. */
export class BookView {
  private readonly leaf = new THREE.Group();
  private readonly flap = new THREE.Group();
  private open = 0;
  private goal = 0;
  private time = 0;

  constructor(parent: THREE.Object3D) {
    // The leaf pivots on the spine; its parts are placed relative to it.
    this.leaf.position.x = -0.1;
    this.leaf.add(
      box([0.2, 0.28, 0.014], 0x7d1128, [0.1, 0, -0.032]),
      box([0.17, 0.25, 0.024], 0xf4e3b0, [0.11, 0, -0.01]),
      box([0.014, 0.1, 0.006], 0xf2c14e, [0.11, 0.02, -0.04], 0.3),
      box([0.06, 0.014, 0.006], 0xf2c14e, [0.11, 0.04, -0.04], 0.3),
    );
    this.flap.position.x = -0.1;
    this.flap.add(box([0.16, 0.24, 0.004], 0xfff4d6, [0.09, 0, 0]));
    parent.add(this.leaf, this.flap);
    this.flap.visible = false;
  }

  setOpen(open: boolean): void {
    this.goal = open ? 1 : 0;
  }

  update(frameDt: number): void {
    this.time += frameDt;
    const step = frameDt / 0.18;
    this.open = this.goal > this.open ? Math.min(1, this.open + step) : Math.max(0, this.open - step);
    this.leaf.rotation.y = this.open * 2.7;
    this.flap.visible = this.open > 0.05;
    // The loose page lifts and settles as the book flutters.
    this.flap.rotation.y = this.open * (1.3 + 0.5 * Math.sin(this.time * 22));
  }
}

/** Burgundy leather, gold page edges, a small gold Latin cross on the cover; cover toward −Z. */
export function createBook(): { prop: Prop; view: BookView } {
  const prop = new Prop();
  prop.content.add(
    box([0.17, 0.25, 0.024], 0xf4e3b0, [0.01, 0, 0.012]),
    box([0.2, 0.28, 0.014], 0x7d1128, [0, 0, 0.032]),
    box([0.025, 0.28, 0.078], 0x6a0f22, [-0.1, 0, 0]),
  );
  return { prop, view: new BookView(prop.content) };
}

export { FlaskProp } from './flask/FlaskProp';

/** The rope strap across the chest that holds the cross; gone while the cross is. */
export function createStrap(): Prop {
  const prop = new Prop();
  const rope = box([0.035, 0.56, 0.02], 0x9a7436, [0, 0, 0]);
  rope.rotation.z = -0.5;
  prop.content.add(rope);
  return prop;
}
