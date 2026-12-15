import { Vector3 } from 'three';
import { PARTICLES_PER_STROKE, type EnergyParticles } from './EnergyParticles';

const right = new Vector3();
const up = new Vector3();
const a = new Vector3();
const b = new Vector3();
const tip = new Vector3();
const fork = new Vector3();
const Y = new Vector3(0, 1, 0);
const X = new Vector3(1, 0, 0);
export const JET_CAPACITY = 40 * PARTICLES_PER_STROKE;

/** Trail from a hot head along a unit vector pointing back toward the source. */
export function energyJet(
  batch: EnergyParticles, head: Vector3, back: Vector3, length: number, radius: number,
  time: number, electric: boolean,
): void {
  batch.beginJet(time);
  right.crossVectors(back, Math.abs(back.y) > 0.95 ? X : Y).normalize();
  up.crossVectors(right, back);
  if (electric) {
    // Keep the trunk continuous as each fork strikes. Both ends stay on the shot axis.
    const phase = Math.floor(time * 24) * 13.27;
    const jitter = Math.min(radius * 1.32, length * 0.1);
    a.copy(head);
    for (let i = 1; i <= 14; i++) {
      const t = i / 14;
      const k = Math.sin(t * Math.PI) * jitter;
      const seed = i * i * 7.13 + phase;
      b.copy(head).addScaledVector(back, t * length)
        .addScaledVector(right, Math.sin(seed) * k)
        .addScaledVector(up, Math.sin(seed * 3.71) * k);
      if (i % 3 === 0) {
        fork.copy(b).addScaledVector(back, length * 0.06)
          .addScaledVector(right, k * Math.cos(i + phase) * 1.4)
          .addScaledVector(up, k * Math.sin(i + phase) * 1.4);
        tip.copy(fork).addScaledVector(back, length * 0.07).addScaledVector(up, Math.sin(phase + i) * k);
        batch.stroke(b, fork, radius * 0.36, radius * 0.19, true);
        batch.stroke(fork, tip, radius * 0.19, 0, true);
      }
      batch.stroke(a, b, radius * (1 - t * 0.7), radius * (1 - t * 0.72), true);
      a.copy(b);
    }
  } else {
    // Three wind-swept tongues. Draw from the tips inward to keep the centre hot.
    for (let lane = -1; lane <= 1; lane++) {
      const reach = length * (1 - Math.abs(lane) * 0.29);
      let width = 0;
      for (let i = 10; i >= 0; i--) {
        const t = i / 10;
        const wave = t * 7 - time * 16 + lane * 2;
        const bend = Math.min(radius, reach * 0.23) * t;
        b.copy(head).addScaledVector(back, reach * t)
          .addScaledVector(right, bend * (lane * 1.6 + Math.sin(wave) * 0.6))
          .addScaledVector(up, bend * (1.1 + Math.cos(wave * 0.72) * 0.76));
        const next = radius * (lane === 0 ? 1 : 0.56) * (1 - t) * (1 + 0.16 * Math.sin(wave));
        if (i < 10) batch.stroke(a, b, width, next, false);
        a.copy(b);
        width = next;
      }
    }
    for (let i = 0; i < 6; i++) {
      const t = (time * 3.8 + i * 0.61) % 1;
      b.copy(head).addScaledVector(back, length * t)
        .addScaledVector(right, radius * Math.sin(i * 4) * (1 + t))
        .addScaledVector(up, radius * (t + Math.cos(i * 3)));
      a.copy(b).addScaledVector(back, radius * 0.32);
      batch.stroke(a, b, 0, radius * 0.13, false, 1 - t);
    }
  }
  batch.stroke(head, head, radius, radius, electric);
}
