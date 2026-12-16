import { expect, it } from 'vitest';
import { Vector3 } from 'three';
import { EnergyParticles } from './EnergyParticles';
import { blockRock, octCos, octSin } from './faceted';
import { tendrils, wave } from './water';
import { windCoil } from './wind';

it('moves along straight edges through a full turn in either direction', () => {
  for (let i = -8; i < 8; i++) {
    const start = i * Math.PI / 4;
    const end = start + Math.PI / 4;
    for (const [edge, circle] of [[octCos, Math.cos], [octSin, Math.sin]] as const) {
      expect(edge(start)).toBeCloseTo(circle(start));
      expect(edge((start + end) / 2)).toBeCloseTo((circle(start) + circle(end)) / 2);
    }
  }
});

it('uses closed blocks with flat faces for elemental particles and stone', () => {
  const pool = new EnergyParticles(1200);
  const origin = new Vector3();
  windCoil(pool, origin, new Vector3(0, 1, 0), -3, 2, 0.2, 1, 2, 0.1, 1);
  wave(pool, origin, 1, 0.8, 1, 0.3, 1, 1);
  tendrils(pool, origin, -2, 0.2, 0.8, 1);
  pool.flush();
  const geometry = pool.mesh.geometry;
  const stone = blockRock();
  expect(geometry.index!.count).toBe(36);
  const { style, centerSize } = geometry.attributes;
  const kinds = new Set<number>();
  for (let i = 0; i < geometry.instanceCount; i++) {
    kinds.add(style.getX(i));
    expect(centerSize.getW(i)).toBeGreaterThan(0);
  }
  expect(kinds).toEqual(new Set([2, 3, 4]));
  for (const shape of [geometry, stone]) {
    const normals = shape.getAttribute('normal');
    for (let i = 0; i < normals.count; i++) {
      expect(new Vector3().fromBufferAttribute(normals, i).manhattanLength()).toBe(1);
    }
  }
  pool.dispose();
  stone.dispose();
});
