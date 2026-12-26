import { nightSource } from '../../../render/NightLights';
import { Vector3 } from 'three';
import { EnergyParticles, noise, PARTICLES_PER_STROKE } from '../../../vfx/EnergyParticles';

const TAU = Math.PI * 2;
// Align rising blocks into columns without moving them off the circular hit area.
const column = TAU / 96;
const a = new Vector3();
const b = new Vector3();

// Seeds are fixed for each emitter, so changing the frame rate never reshuffles the ring.
const seeds = Array.from({ length: 2500 }, (_, i) => ({
  angle: TAU * noise(i), offset: noise(i + 17), speed: 0.76 + noise(i + 53) * 0.59,
  size: noise(i + 101), depth: noise(i + 197) - 0.5,
}));

export class ElementCurtain {
  private readonly particles = new EnergyParticles(seeds.length + 16 * 14 * PARTICLES_PER_STROKE);
  readonly mesh = this.particles.mesh;
  private readonly spill = nightSource(this.mesh, 0xff701c, 34, 9);
  private time = 0;

  reset(): void {
    this.time = 0;
    this.particles.clear();
  }

  update(dt: number, remaining: number, radius: number, width: number, height: number, electric: boolean, grain = 1): void {
    this.time += dt;
    const time = this.time;
    const fade = Math.min(1, remaining / 0.22, 0.55 + time * 6);
    this.spill.radius = Math.max(0, radius);
    this.spill.from.y = Math.max(0.5, height * 0.44);
    this.spill.gain = fade * grain * (1 + Math.min(2, height * 0.3));
    this.spill.color = electric ? 0xa2cbff : 0xff701c;
    this.particles.clear(time);
    for (const seed of seeds) {
      const age = (seed.offset + time * seed.speed) % 1;
      const angle = Math.round((seed.angle + age * age * 0.45 + time * 0.33) / column) * column;
      const wave = Math.sin(seed.angle * 14 + time * 3) * 0.19 + Math.cos(seed.angle * 29 - time * 4) * 0.08;
      const r = radius + seed.depth * width + Math.sin(angle * 7 - time * 5) * age * 0.12;
      const ember = seed.size < 0.21;
      const y = height * age * (ember || electric ? 1 : 0.72 + wave);
      const size = (ember ? 0.066 : (0.055 + seed.size * 0.18) * (1 - age * 0.55)) * grain;
      const opacity = fade * Math.min(1, (1 - age) * 4) * (electric && !ember ? 0.5 : 0.9);
      const x = Math.cos(angle);
      const z = Math.sin(angle);
      this.particles.particle(x * r, y, z * r, size, electric ? 'lightning' : 'fire',
        ember ? 1 : 0.79 - age * 0.88 + seed.depth * 0.4, opacity, -z * age, 1, x * age);
    }

    // Thread the blue motes with sparks travelling along jagged, changing paths.
    if (electric) {
      const frame = Math.floor(time * 16);
      for (let i = 0; i < 16; i++) {
        const phase = TAU * i / 16 + time * 0.35;
        for (let j = 0; j <= 14; j++) {
          const t = j / 14;
          const angle = phase + (noise(frame * 23 + i * 17 + j) - 0.5) * 0.18 + t * 0.3;
          b.set(Math.cos(angle) * radius, height * t, Math.sin(angle) * radius);
          if (j) this.particles.stroke(a, b, 0.146, 0.1, true, fade);
          a.copy(b);
        }
      }
    }
    this.particles.flush();
  }

  dispose(): void { this.particles.dispose(); }
}
