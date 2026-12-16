import { octCos, octSin } from './faceted';
import { Vector3 } from 'three';
import { noise, type EnergyParticles } from './EnergyParticles';

const point = new Vector3();
const side = new Vector3();
const up = new Vector3(0, 1, 0);
const right = new Vector3(1, 0, 0);

/** Dark undercurrent, translucent body and broken white crest along a moving stream. */
function crest(batch: EnergyParticles, p: Vector3, dx: number, dy: number, dz: number,
  radius: number, seed: number, alpha: number): void {
  const ripple = noise(seed);
  batch.particle(p.x, p.y, p.z, radius, 'water', 0.12 + ripple * 0.22, alpha, dx, dy, dz);
  batch.particle(p.x, p.y + radius * 0.29, p.z, radius * 0.65, 'water', 0.6, alpha, dx, dy, dz);
  if (ripple > 0.35) {
    batch.particle(p.x, p.y + radius * 0.56, p.z, radius * 0.22, 'water', 1, alpha, dx, dy, dz);
  }
}

/** A curling sheet with a lifted leading edge and detached spray. */
export function wave(batch: EnergyParticles, center: Vector3, phase: number, radius: number,
  rise: number, width: number, turns: number, alpha: number, tilt = 0): void {
  const count = Math.ceil(60 * turns);
  const sweep = turns * Math.PI * 2;
  for (let i = 0; i < count; i++) {
    const t = i / count;
    const a = phase + t * sweep;
    const c = octCos(a), s = octSin(a);
    const envelope = Math.sin(t * Math.PI);
    const r = radius * (0.84 + 0.16 * t + 0.04 * Math.sin(a * 3 - phase));
    const y = rise * t + tilt * s + width * 0.24 * Math.sin(5 * a + phase);
    point.set(center.x + r * c, center.y + y, center.z + r * s);
    const dy = rise / sweep + tilt * c;
    crest(batch, point, -r * s, dy, r * c, width * Math.sqrt(envelope), i, alpha);
    if (i % 3 === 0) {
      const life = (noise(i + 17) + phase * 0.12) % 1;
      const spread = width * life * 1.6;
      batch.particle(point.x + c * spread, point.y + width * (0.6 + 3 * life * (1 - life)),
        point.z + s * spread, width * 0.12, 'water', 1, alpha * envelope * (1 - life), c, 1 - 2 * life, s);
    }
  }
}

export function waterShot(batch: EnergyParticles, head: Vector3, back: Vector3, length: number, age: number): void {
  side.crossVectors(back, Math.abs(back.y) > 0.95 ? right : up).normalize();
  for (let i = 0; i < 52; i++) {
    const t = i / 52;
    const a = t * 6 + age * 16;
    point.copy(head).addScaledVector(back, length * t).addScaledVector(side, 0.19 * t * octSin(a));
    point.y += 0.12 * t * octCos(a);
    crest(batch, point, back.x, back.y, back.z, 0.29 * (1 - t), i, 1 - t * t);
    if (i % 3 === 0) {
      point.addScaledVector(side, (noise(i) - 0.5) * 0.55);
      batch.particle(point.x, point.y + noise(i + 41) * 0.23, point.z, 0.036,
        'water', 1, 1 - t, back.x, back.y, back.z);
    }
  }
}

/** Two twisting, tapering red filaments with suspended flecks. */
export function tendrils(batch: EnergyParticles, center: Vector3, phase: number,
  radius: number, height: number, alpha: number): void {
  for (let strand = 0; strand < 2; strand++) {
    for (let i = 0; i < 56; i++) {
      const t = i / 56;
      const a = phase + strand * Math.PI + t * 7 + Math.sin(phase + t * 10) * 0.6;
      const c = octCos(a), s = octSin(a);
      const r = radius * (0.8 + 0.3 * Math.sin(phase * 2 + t * 13));
      const x = center.x + r * c, z = center.z + r * s;
      const y = center.y + height * (t - 0.45);
      const size = radius * 0.32 * Math.sin(Math.PI * t);
      batch.particle(x, y, z, size, 'blood', 0.24 + 0.23 * s, alpha, -s, 0.65, c);
      batch.particle(x + c * size * 0.4, y, z + s * size * 0.4, size * 0.35, 'blood', 1, alpha, -s, 0.65, c);
      if (i % 4 === 0) batch.particle(x + c * radius * noise(i), y, z + s * radius * noise(i),
        radius * 0.055, 'blood', 1, alpha * (1 - t), 0, 1, 0);
    }
  }
}
