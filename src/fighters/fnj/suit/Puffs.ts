// Bursts of little blocks: dust under his feet, scraps of the burst suit. Render only, pooled.
import { MathUtils } from 'three';
import { noise } from '../../../vfx/EnergyParticles';
import { Motes } from '../view/Motes';

const BURSTS = 12;

export class Puffs {
  readonly mesh;
  private readonly motes: Motes;
  private readonly bursts = Array.from({ length: BURSTS }, () => ({ x: 0, y: 0, z: 0, radius: 0, age: Infinity, seed: 0 }));
  private next = 0;

  /** `rise`: how much of the way out is upward. */
  constructor(color: number, opacity: number, private readonly each: number, private readonly life: number, private readonly rise: number) {
    this.motes = new Motes(BURSTS * each, color, opacity);
    this.mesh = this.motes.mesh;
  }

  burst(x: number, y: number, z: number, radius: number): void {
    const b = this.bursts[this.next]!;
    this.next = (this.next + 1) % BURSTS;
    Object.assign(b, { x, y, z, radius, age: 0 });
    b.seed += 17;
  }

  update(dt: number): void {
    const { motes, each, life, rise } = this;
    motes.begin();
    for (const b of this.bursts) {
      if (b.age >= life) continue;
      b.age += dt;
      const t = Math.min(1, b.age / life), out = b.radius * (1 - (1 - t) ** 3);
      for (let i = 0; i < each; i++) {
        const a = noise(i + b.seed), c = noise(i * 3 + b.seed + 5), angle = 2 * Math.PI * (i + a) / each;
        const far = out * (0.45 + 0.55 * c);
        motes.add(b.x + Math.cos(angle) * far, b.y + rise * far * (a * 1.6 - 0.2) + 0.05 - 0.4 * rise * b.radius * t * t,
          b.z + Math.sin(angle) * far, Math.min(2, b.radius) * MathUtils.lerp(0.07, 0.15, c) * (1 - t));
      }
    }
    motes.end();
  }

  dispose(): void { this.motes.dispose(); }
}
