import { octCos, octSin } from './faceted';
import { Vector3 } from 'three';
import { noise, type EnergyParticles } from './EnergyParticles';

const X = new Vector3(1, 0, 0);
const Y = new Vector3(0, 1, 0);
const side = new Vector3();
const top = new Vector3();
const point = new Vector3();
const tangent = new Vector3();
const TAU = 2 * Math.PI;

/** A tapering curl of blue-white motes, stretched along the spiral's local tangent. */
export function windCoil(
  particles: EnergyParticles, origin: Vector3, axis: Vector3, phase: number,
  length: number, start: number, end: number, turns: number, width: number, opacity: number,
): void {
  side.crossVectors(axis, Math.abs(axis.y) > 0.95 ? X : Y).normalize();
  top.crossVectors(axis, side);
  const count = Math.ceil(36 * turns);
  for (let i = 0; i < count; i++) {
    const t = i / count;
    const angle = phase + t * TAU * turns;
    const envelope = Math.sin(t * Math.PI);
    const r = start + (end - start) * t + width * (noise(i) - 0.5) * 0.4;
    const c = octCos(angle);
    const s = octSin(angle);
    point.copy(origin).addScaledVector(axis, t * length)
      .addScaledVector(side, r * c).addScaledVector(top, r * s);
    tangent.copy(axis).multiplyScalar(length / (TAU * turns))
      .addScaledVector(side, -r * s).addScaledVector(top, r * c);
    particles.particle(point.x, point.y, point.z, width * (0.35 + envelope * 0.8),
      'wind', 0.52 + 0.48 * Math.sin(angle * 2 + phase), opacity * envelope,
      tangent.x, tangent.y, tangent.z);
  }
}

/** Several latitudes share a rotating axis so the sphere reads from the side and above. */
export function windBall(
  particles: EnergyParticles, center: Vector3, axis: Vector3, radius: number, phase: number, fade = 1,
): void {
  side.crossVectors(axis, Math.abs(axis.y) > 0.95 ? X : Y).normalize();
  top.crossVectors(axis, side);
  // A diffuse shell behind the narrow bands gives the ball volume between turns.
  for (let i = 0; i < 100; i++) {
    const h = i * 0.02 - 1;
    const angle = i * 2.4 - phase * 0.3;
    const r = radius * Math.sqrt(1 - h * h) * 0.94;
    point.copy(center).addScaledVector(axis, h * radius)
      .addScaledVector(side, r * octCos(angle)).addScaledVector(top, r * octSin(angle));
    particles.particle(point.x, point.y, point.z, radius * 0.49, 'wind', 0, 0.28 * fade, 0, 0, 0);
  }
  for (let i = 0; i < 210; i++) {
    const t = i / 210;
    const h = t * 2 - 1;
    const angle = phase + t * TAU * 6.4 + 0.55 * Math.sin(t * 18 - phase * 0.45);
    const c = octCos(angle);
    const s = octSin(angle);
    const span = Math.sqrt(1 - h * h);
    const r = radius * span * (0.95 + noise(i) * 0.09);
    point.copy(center).addScaledVector(axis, h * radius)
      .addScaledVector(side, r * c).addScaledVector(top, r * s);
    tangent.copy(side).multiplyScalar(-s).addScaledVector(top, c).addScaledVector(axis, 0.06);
    const gleam = 0.5 + 0.5 * Math.sin(angle * 1.56 + phase * 0.3);
    particles.particle(point.x, point.y, point.z, radius * (0.085 + 0.12 * gleam),
      'wind', gleam, (0.22 + 0.51 * gleam) * fade, tangent.x, tangent.y, tangent.z);
  }
  particles.particle(center.x, center.y, center.z, radius * 1.4, 'wind', 0.12, 0.51 * fade, 0, 0, 0);
}
