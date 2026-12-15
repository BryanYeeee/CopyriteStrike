// The book, the flask and the chest strap (docs/j-christ-kit.md §5, §11): models only. Where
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

const SPARKLE_TIME = 0.4;
const SWIRL_TIME = 0.3;
const HOLY = new THREE.Color(0x5fd7ff);
const WINE = new THREE.Color(0x7d1128);

/** A round-bottomed glass flask with a cork; the liquid's colour follows the mode. */
export class FlaskProp {
  readonly prop = new Prop();
  private readonly liquid = new THREE.MeshStandardMaterial({
    color: HOLY, emissive: HOLY, emissiveIntensity: 0.9, roughness: 0.3,
  });
  private readonly glass = new THREE.MeshStandardMaterial({
    color: 0xcfe8f0, roughness: 0.1, transparent: true, opacity: 0.35,
  });
  private readonly cork = new THREE.MeshStandardMaterial({ color: 0x9a6b3c, roughness: 0.9 });
  private sparkleLeft = 0;
  private readonly sparks: THREE.Mesh[] = [];
  private swirlLeft = 0;
  /** 0 holy … 1 wine, easing toward `goal`. */
  private mix = 0;
  private goal = 0;

  constructor() {
    const bulb = new THREE.Mesh(new THREE.SphereGeometry(0.095, 12, 9), this.glass);
    const fill = new THREE.Mesh(new THREE.SphereGeometry(0.08, 12, 9), this.liquid);
    fill.position.y = -0.012;
    const neck = new THREE.Mesh(new THREE.CylinderGeometry(0.03, 0.036, 0.1, 8), this.glass);
    neck.position.y = 0.12;
    const stopper = new THREE.Mesh(new THREE.CylinderGeometry(0.032, 0.026, 0.05, 8), this.cork);
    stopper.position.y = 0.195;
    this.fill = fill;
    this.prop.content.add(bulb, fill, neck, stopper);
    for (let i = 0; i < 4; i++) {
      const spark = new THREE.Mesh(
        new THREE.SphereGeometry(0.015, 5, 4), new THREE.MeshBasicMaterial({ color: 0xffffff }),
      );
      spark.visible = false;
      this.sparks.push(spark);
      this.prop.content.add(spark);
    }
    this.apply();
  }

  private readonly fill: THREE.Mesh;

  /** A small sparkle round the flask, as it refills. */
  sparkle(): void {
    this.sparkleLeft = SPARKLE_TIME;
  }

  /** A quick swirl in the liquid, as the mode swaps. */
  swirl(): void {
    this.swirlLeft = SWIRL_TIME;
  }

  setMode(mode: 'holy' | 'wine'): void {
    this.goal = mode === 'wine' ? 1 : 0;
  }

  /** The liquid fades to the other colour over 0.3 s. */
  update(frameDt: number): void {
    this.animate(frameDt);
    if (this.mix === this.goal) return;
    const step = frameDt / 0.3;
    this.mix = this.goal > this.mix ? Math.min(this.goal, this.mix + step)
      : Math.max(this.goal, this.mix - step);
    this.apply();
  }

  private animate(frameDt: number): void {
    if (this.sparkleLeft > 0) {
      this.sparkleLeft = Math.max(0, this.sparkleLeft - frameDt);
      const t = 1 - this.sparkleLeft / SPARKLE_TIME;
      this.sparks.forEach((spark, i) => {
        spark.visible = this.sparkleLeft > 0;
        const a = i * 1.7 + t * 4;
        spark.position.set(Math.cos(a) * 0.12, -0.05 + t * 0.3 + i * 0.03, Math.sin(a) * 0.12);
        spark.scale.setScalar(1 - t);
      });
    }
    this.swirlLeft = Math.max(0, this.swirlLeft - frameDt);
    const s = this.swirlLeft / SWIRL_TIME;
    this.fill.rotation.y = (1 - s) * Math.PI * 4;
    this.fill.scale.set(1 + 0.2 * Math.sin((1 - s) * Math.PI * 4) * s, 1, 1 - 0.2 * Math.sin((1 - s) * Math.PI * 4) * s);
  }

  private apply(): void {
    this.prop.content.scale.setScalar(1 + 0.3 * this.mix); // wine: a larger flask
    this.liquid.color.lerpColors(HOLY, WINE, this.mix);
    this.liquid.emissive.lerpColors(HOLY, WINE, this.mix);
    this.liquid.emissiveIntensity = 0.9 - 0.55 * this.mix;
  }

  dispose(): void {
    this.prop.dispose();
    this.liquid.dispose();
    this.glass.dispose();
    this.cork.dispose();
  }
}

/** The rope strap across the chest that holds the cross; gone while the cross is. */
export function createStrap(): Prop {
  const prop = new Prop();
  const rope = box([0.035, 0.56, 0.02], 0x9a7436, [0, 0, 0]);
  rope.rotation.z = -0.5;
  prop.content.add(rope);
  return prop;
}
