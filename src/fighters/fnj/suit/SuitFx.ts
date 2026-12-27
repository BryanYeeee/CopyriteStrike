// The Suit's air: rings that race outward, wind sucked in before a clap, and the mark he drops on. Render only.
import { AdditiveBlending, DoubleSide, Group, MathUtils, Mesh, MeshBasicMaterial, NormalBlending, RingGeometry } from 'three';
import { noise } from '../../../vfx/EnergyParticles';
import { Motes } from '../view/Motes';

const RINGS = 5;
const RING_TIME = 0.32;
const WIND = 60;

export class SuitFx {
  readonly root = new Group();
  private readonly rings = Array.from({ length: RINGS }, () => ({ mesh: ring(0xffe2a0, 0.93, true), age: Infinity, radius: 0 }));
  private readonly mark = ring(0xffb020, 0.82, false);
  private readonly wind = new Motes(WIND, 0xffffff, 0.75);
  private next = 0;
  private time = 0;

  constructor() {
    this.root.add(...this.rings.map((r) => r.mesh), this.mark, this.wind.mesh);
  }

  burst(x: number, y: number, z: number, radius: number): void {
    const r = this.rings[this.next]!;
    this.next = (this.next + 1) % RINGS;
    r.mesh.position.set(x, y, z);
    r.radius = radius;
    r.age = 0;
  }

  /** `at`: where he will land, if he is about to. `suck`: how hard he draws the air in at `x, y, z`. */
  update(dt: number, at: Readonly<{ x: number; y: number; z: number }> | null, suck: number, x: number, y: number, z: number): void {
    this.time += dt;
    for (const r of this.rings) {
      r.age += dt;
      const t = r.age / RING_TIME;
      r.mesh.visible = t < 1;
      if (t >= 1) continue;
      r.mesh.scale.setScalar(Math.max(0.01, r.radius * (1 - (1 - t) ** 2)));
      r.mesh.material.opacity = 0.5 * (1 - t);
    }
    this.mark.visible = !!at;
    if (at) {
      this.mark.position.set(at.x, at.y + 0.06, at.z);
      this.mark.scale.setScalar(1.5 + 0.18 * Math.sin(this.time * 22));
    }
    this.wind.begin();
    if (suck > 0) {
      const reach = MathUtils.lerp(2.5, 6.5, suck);
      for (let i = 0; i < WIND; i++) {
        const t = (this.time * (1.5 + noise(i)) + noise(i + 9)) % 1, far = 0.5 + reach * (1 - t) ** 1.4;
        const angle = 2.4 * i + 1.6 * t;
        this.wind.add(x + Math.cos(angle) * far, y + (noise(i + 21) - 0.5) * 2.6 * (1 - t), z + Math.sin(angle) * far, 0.1 * suck * Math.sin(Math.PI * t) + 0.02);
      }
    }
    this.wind.end();
  }

  dispose(): void {
    for (const mesh of [...this.rings.map((r) => r.mesh), this.mark]) {
      mesh.geometry.dispose();
      mesh.material.dispose();
    }
    this.wind.dispose();
  }
}

function ring(color: number, inner: number, glow: boolean): Mesh<RingGeometry, MeshBasicMaterial> {
  const mesh = new Mesh(new RingGeometry(inner, 1, 48).rotateX(-Math.PI / 2), new MeshBasicMaterial({
    color, transparent: true, opacity: 0.8, depthWrite: false, side: DoubleSide, blending: glow ? AdditiveBlending : NormalBlending,
  }));
  mesh.visible = false;
  mesh.userData.skipSoulMask = true;
  return mesh;
}
