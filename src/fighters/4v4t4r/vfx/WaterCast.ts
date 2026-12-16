import { Vector3 } from 'three';
import type { Combatant } from '../../../combat/types';
import { EnergyParticles } from '../../../vfx/EnergyParticles';
import { tendrils, wave } from '../../../vfx/water';

const center = new Vector3();

export class WaterCast {
  private readonly particles = new EnergyParticles(1500);
  readonly mesh = this.particles.mesh;
  private readonly splashes = Array.from({ length: 4 }, () => ({ point: new Vector3(), life: 0 }));
  private next = 0;
  private bound: Combatant | null = null;
  private remaining = 0;
  private time = 0;

  readonly splash = (point: Vector3): void => {
    const hit = this.splashes[this.next];
    this.next = (this.next + 1) % this.splashes.length;
    hit.point.copy(point);
    hit.life = 0.32;
  };

  bind(target: Combatant, duration: number): void {
    this.bound = target;
    this.remaining = duration;
  }

  update(dt: number): void {
    this.time += dt;
    this.particles.clear();
    for (const hit of this.splashes) {
      if (hit.life <= 0) continue;
      hit.life = Math.max(0, hit.life - dt);
      const t = 1 - hit.life / 0.32;
      center.copy(hit.point).y += t * (1 - t) * 1.4;
      wave(this.particles, center, t * 4, 0.15 + t * 0.77, 0.14, 0.18, 1, 1 - t, 0.24);
    }
    this.remaining -= dt;
    if (this.remaining <= 0) this.bound = null;
    if (this.bound) {
      center.copy(this.bound.position).y += this.bound.height * 0.5;
      tendrils(this.particles, center, this.time * 7, this.bound.radius * 1.6,
        this.bound.height, Math.min(1, this.remaining * 8));
    }
    this.particles.flush();
  }

  reset(): void {
    this.bound = null;
    for (const hit of this.splashes) hit.life = 0;
    this.particles.clear();
  }

  dispose(): void { this.particles.dispose(); }
}
