// The Basilisk is only a saved model now; Rattlesnake Jake took its place.
import type { BufferGeometry } from 'three';
import { expect, it } from 'vitest';
import { BODY, HEAD, LENGTH, radiusAt } from './anatomy';
import { bodyGeometry, shadowGeometry } from './bodyMesh';
import { bladeGeometry, headGeometry, jawGeometry, tongueGeometry } from './headMesh';

it('is a third of the arena wall long, three M-Men in radius and four across the cheek', () => {
  expect(LENGTH).toBeCloseTo(428.7, 0);
  expect(radiusAt(120)).toBeCloseTo(BODY, 1);
  expect(HEAD / BODY).toBeCloseTo(4 / 3);
  expect(radiusAt(LENGTH)).toBeLessThan(2);
});

it('builds sound meshes', () => {
  const meshes: [string, BufferGeometry][] = [
    ['body', bodyGeometry()], ['shadow', shadowGeometry()], ['head', headGeometry()], ['jaw', jawGeometry()],
    ['tongue', tongueGeometry()], ['blade', bladeGeometry()],
  ];
  for (const [name, geometry] of meshes) {
    for (const [key, attribute] of Object.entries(geometry.attributes)) {
      expect((attribute.array as Float32Array).every(Number.isFinite), `${name} ${key}`).toBe(true);
    }
    const { count } = geometry.attributes.position!;
    const { index } = geometry;
    if (index) expect((index.array as Uint16Array).every((i) => i < count), name).toBe(true);
  }
});
