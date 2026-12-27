// Three ribbons of the sword's colour, wound round F's flight behind him (§13). Render only.
import { Group, Vector3 } from 'three';
import { Tendril } from '../view/Tendril';

const COUNT = 3;
const LENGTH = 6;
const RADIUS = 0.42;
/** How fast they are left behind once he stops (s). */
const FADE = 0.18;
/** Of a turn, from one end to the other. */
const WIND = 0.55;
const UP = new Vector3(0, 1, 0);
const _side = new Vector3();
const _up = new Vector3();
const _at = new Vector3();

export class Streaks {
  readonly root = new Group();
  private readonly ribbons = Array.from({ length: COUNT }, () => new Tendril(0xffffff));
  private flown = 0;
  private life = 0;
  private readonly head = new Vector3();
  private readonly dir = new Vector3(0, 0, -1);
  private readonly last = new Vector3();
  private roll = 0;

  constructor() {
    for (const { mesh } of this.ribbons) {
      mesh.castShadow = false;
      mesh.material.transparent = true;
      mesh.material.depthWrite = false;
      mesh.material.emissiveIntensity = 0.9;
      this.root.add(mesh);
    }
  }

  set color(hex: number) {
    for (const { mesh: { material } } of this.ribbons) {
      material.color.setHex(hex);
      material.emissive.setHex(hex);
    }
  }

  start(): void { this.flown = this.life = 0; }

  /** `head`: F's middle, or null once he has stopped. */
  update(dt: number, head: Readonly<Vector3> | null, dir: Readonly<Vector3>, roll: number): void {
    if (head) {
      if (this.life > 0) this.flown += this.last.distanceTo(head);
      this.last.copy(head);
      this.head.copy(head);
      this.dir.copy(dir);
      this.roll = roll;
      this.life = 1;
    } else this.life = Math.max(0, this.life - dt / FADE);
    const length = Math.min(LENGTH, this.flown) * (0.3 + 0.7 * this.life);
    const shown = this.life > 0 && length > 0.3;
    for (let i = 0; i < COUNT; i++) {
      const { curve, mesh } = this.ribbons[i]!;
      mesh.visible = shown;
      if (!shown) continue;
      mesh.material.opacity = 0.8 * this.life;
      _side.crossVectors(Math.abs(this.dir.y) > 0.95 ? _at.set(1, 0, 0) : UP, this.dir).normalize();
      _up.crossVectors(this.dir, _side);
      for (const [n, point] of [curve.v0, curve.v1, curve.v2, curve.v3].entries()) {
        const angle = this.roll + 2 * Math.PI * (i / COUNT - WIND * n / 3);
        point.copy(this.head).addScaledVector(this.dir, 0.4 - length * n / 3)
          .addScaledVector(_side, Math.cos(angle) * RADIUS).addScaledVector(_up, Math.sin(angle) * RADIUS);
      }
      this.ribbons[i]!.update(0.055, 0.004);
    }
  }

  dispose(): void { for (const ribbon of this.ribbons) ribbon.dispose(); }
}
