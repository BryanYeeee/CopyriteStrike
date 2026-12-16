import { octCos, octSin } from '../../../vfx/faceted';
import { Vector3 } from 'three';
import { EnergyParticles, PARTICLES_PER_STROKE } from '../../../vfx/EnergyParticles';
import { energyJet } from '../../../vfx/energyJet';
import type { PresentContext } from '../../types';

const hand = new Vector3();
const a = new Vector3();
const b = new Vector3();
const up = new Vector3(0, 1, 0);
const back = new Vector3();

/** World-space casting and impact particles. Impacts stay at the contact point across element changes. */
export class FireCast {
  private readonly trails = new EnergyParticles(640 * PARTICLES_PER_STROKE);
  readonly mesh = this.trails.mesh;
  private time = 0;
  private release = 0;
  private electric = false;
  private power = 0;
  private next = 0;
  private readonly flashes = Array.from({ length: 8 }, () => ({
    point: new Vector3(), age: Infinity, electric: false, radius: 0,
  }));

  launch(electric: boolean, power: number): void {
    this.release = 0.2;
    this.electric = electric;
    this.power = power;
  }

  readonly impact = (point: Vector3, electric: boolean, radius: number): void => {
    const flash = this.flashes[this.next];
    this.next = (this.next + 1) % this.flashes.length;
    flash.point.copy(point);
    flash.age = 0;
    flash.radius = radius;
    flash.electric = electric;
  };

  update({ presenter, snapshot }: PresentContext, dt: number, charge: number, lightning: boolean): void {
    this.time += dt;
    this.trails.clear(this.time);
    this.release = Math.max(0, this.release - dt);
    if (charge > 0 || this.release > 0) presenter.getSocket('handR', hand);
    if (charge > 0) {
      const radius = charge * (1.35 + 0.08 * Math.sin(this.time * 24));
      energyJet(this.trails, hand, up, radius * 1.65, radius, this.time, lightning);
      // Two gathering arcs rotate in tilted planes around the palm.
      for (let i = 0; i < 2; i++) {
        for (let j = 0; j <= 12; j++) {
          const t = j / 12;
          const angle = this.time * 10 + i * Math.PI + t * 4;
          const r = radius * (1.6 - 0.8 * t);
          const flicker = lightning ? Math.sin(Math.floor(this.time * 24) + j * 12.1) * 0.28 : 0;
          b.set(octCos(angle), octSin(angle) * 0.75 + flicker, octSin(angle + i)).multiplyScalar(r).add(hand);
          if (j) this.trails.stroke(a, b, radius * t * 0.28, radius * t * 0.33, lightning);
          a.copy(b);
        }
      }
    } else if (this.release > 0) {
      const strength = this.release / 0.2;
      const radius = (0.27 + this.power * 0.23) * strength;
      back.copy(snapshot.aimDir).normalize();
      energyJet(this.trails, hand, back, strength * (this.electric ? 2.2 : 1.2), radius, this.time, this.electric);
    }
    for (const flash of this.flashes) {
      if (flash.age >= 0.26) continue;
      flash.age += dt;
      const t = Math.min(1, flash.age / 0.26);
      const reach = flash.radius * (1 - (1 - t) ** 3);
      for (let i = 0; i < 12; i++) {
        const angle = i * Math.PI / 6;
        a.copy(flash.point);
        for (let j = 1; j <= 5; j++) {
          const f = j / 5;
          const bend = flash.electric ? 0.2 * Math.sin(17 * i + 8 * j + Math.floor(t * 6)) : f * 0.62;
          b.set(Math.cos(angle + bend), Math.sin(i * 4) * 0.5 + f * 0.35, Math.sin(angle + bend))
            .multiplyScalar(reach * f).add(flash.point);
          const width = flash.radius * (1 - t) * (flash.electric ? 0.094 : 0.17);
          this.trails.stroke(a, b, width * (1.2 - f), width * (1 - f), flash.electric, 1 - t);
          a.copy(b);
        }
      }
    }
    this.trails.flush();
  }

  reset(): void {
    this.release = 0;
    for (const flash of this.flashes) flash.age = Infinity;
    this.trails.clear();
  }

  dispose(): void { this.trails.dispose(); }
}
