import { Vector3 } from 'three';
import { expect, it } from 'vitest';
import { SIM_DT } from '../../core/constants';
import { EnergyParticles } from '../../vfx/EnergyParticles';
import { energyJet, JET_CAPACITY } from '../../vfx/energyJet';
import { ElementCurtain } from './vfx/elementCurtain';

it('draws simultaneous fire and lightning in one particle pool without moving the source', () => {
  const particles = new EnergyParticles(2 * JET_CAPACITY);
  const head = new Vector3(1, 2, 3);
  const back = new Vector3(0, 1, 0);
  energyJet(particles, head, back, 3, 0.3, 1.2, false);
  const geometry = particles.mesh.geometry;
  const first = geometry.instanceCount;
  energyJet(particles, head, back, 6, 0.3, 1.2, true);
  particles.flush();
  expect(first).toBeGreaterThan(0);
  expect(geometry.instanceCount).toBeGreaterThan(first);
  expect(geometry.instanceCount).toBeLessThan(2 * JET_CAPACITY);
  expect(geometry.attributes.style.getX(0)).toBe(0);
  expect(geometry.attributes.style.getX(first)).toBe(1);
  expect(geometry.attributes.centerSize.array.every(Number.isFinite)).toBe(true);
  expect(head.toArray()).toEqual([1, 2, 3]);
  particles.clear();
  expect(particles.mesh.visible).toBe(false);
  particles.dispose();
});

it.each([false, true])('keeps ring particles in the damage shell and clears on reset (electric %s)', (electric) => {
  const ring = new ElementCurtain();
  ring.update(SIM_DT, 2, 2.8, 0.35, 2.3, electric);
  const { attributes, instanceCount } = ring.mesh.geometry;
  expect(instanceCount).toBeGreaterThan(0);
  const pos = attributes.centerSize;
  const start = pos.getY(0);
  let maxDeviation = 0;
  for (let i = 0; i < instanceCount; i++) {
    maxDeviation = Math.max(maxDeviation, Math.abs(Math.hypot(pos.getX(i), pos.getZ(i)) - 2.8));
  }
  expect(maxDeviation).toBeLessThan(0.31);
  ring.update(SIM_DT, 2 - SIM_DT, 2.8, 0.35, 2.3, electric);
  expect(pos.getY(0)).not.toBe(start);
  ring.reset();
  expect(ring.mesh.visible).toBe(false);
  expect(ring.mesh.geometry.instanceCount).toBe(0);
  ring.dispose();
});
