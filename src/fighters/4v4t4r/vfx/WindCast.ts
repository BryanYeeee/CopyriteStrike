import { Vector3 } from 'three';
import { EnergyParticles } from '../../../vfx/EnergyParticles';
import { windBall, windCoil } from '../../../vfx/wind';
import type { PresentContext } from '../../types';

const palm = new Vector3();
const UP = new Vector3(0, 1, 0);

export class WindCast {
  private readonly particles = new EnergyParticles(1900);
  readonly mesh = this.particles.mesh;
  private time = 0;
  private release = 0;
  private reach = 0;
  private strength = 1;
  private halfAngle = 0;
  private readonly axis = new Vector3();
  private readonly start = new Vector3();
  private next = 0;
  private readonly hits = Array.from({ length: 6 }, () => ({
    point: new Vector3(), axis: new Vector3(), remaining: 0,
  }));

  launch(reach: number, strength: number, dir: Vector3, halfAngle = 0): void {
    this.release = 0.18;
    this.reach = reach;
    this.halfAngle = halfAngle;
    this.strength = strength;
    this.axis.copy(dir);
  }

  readonly impact = (point: Vector3, velocity: Vector3): void => {
    const hit = this.hits[this.next];
    this.next = (this.next + 1) % this.hits.length;
    hit.point.copy(point);
    hit.axis.copy(velocity).normalize().negate();
    hit.remaining = 0.28;
  };

  update({ presenter, snapshot }: PresentContext, dt: number, charge?: number): void {
    this.time += dt;
    if (this.release === 0.18) {
      presenter.getSocket('handR', this.start);
    }
    this.release = Math.max(0, this.release - dt);
    this.particles.clear();
    const phase = this.time * 13;
    if (charge !== undefined) {
      presenter.getSocket('handR', palm);
      windBall(this.particles, palm, UP, 0.13 + 0.25 * charge, phase);
      windCoil(this.particles, palm, snapshot.aimDir, -phase,
        0.4 + charge * 0.4, 0.15 + charge * 0.32, 0.03, 2, 0.08, 0.85);
    }
    if (this.release > 0) {
      const fade = this.release / 0.18;
      const length = this.reach * Math.min(1, 0.25 + 3 * (1 - fade));
      if (this.halfAngle > 0) {
        windCoil(this.particles, this.start, this.axis, -phase,
          length * Math.cos(this.halfAngle), 0.1, length * Math.sin(this.halfAngle),
          2.5, 0.18 + this.strength * 0.18, fade * 0.7);
      }
      const turns = Math.min(5, 1.2 + length * 0.33);
      for (let i = 0; i < 2; i++) {
        windCoil(this.particles, this.start, this.axis, i * Math.PI - phase,
          length, 0.1, Math.min(1.12, length * 0.2) * this.strength, turns, 0.13, fade * 0.85);
      }
    }
    for (const hit of this.hits) {
      if (hit.remaining <= 0) continue;
      hit.remaining = Math.max(0, hit.remaining - dt);
      const t = 1 - hit.remaining / 0.28;
      windCoil(this.particles, hit.point, hit.axis, phase, 0.48, 0.08 + t, 0.6 + t, 2.2, 0.15, 1 - t);
    }
    this.particles.flush();
  }

  reset(): void {
    this.release = 0;
    for (const hit of this.hits) hit.remaining = 0;
    this.particles.clear();
  }

  dispose(): void { this.particles.dispose(); }
}
