import { Box3, Mesh, Vector3 } from 'three';
import { expect, it } from 'vitest';
import { giantGnasher } from './model';

it.each(['Harvester', 'Breaker'] as const)('keeps %s feet on the ground and hands at their wrists', (variant) => {
  const body = giantGnasher(variant);
  body.updateMatrixWorld();
  let feet = 0,
    hands = 0;
  body.traverse((part) => {
    if (!(part instanceof Mesh)) return;
    const geometry = part.geometry;
    geometry.computeBoundingBox();
    const bounds = new Box3().setFromObject(part, true);
    expect(Number.isFinite(bounds.min.y)).toBe(true);
    expect(bounds.min.y).toBeGreaterThan(-0.01);
    if (part.name.endsWith('foot')) {
      feet++;
      expect(bounds.min.y).toBeLessThan(0.03);
    }
    if (part.name.endsWith('claw')) {
      hands++;
      expect(geometry.boundingBox.containsPoint(new Vector3())).toBe(true);
    }
  });
  expect(feet).toBe(6);
  expect(hands).toBe(variant === 'Harvester' ? 4 : 2);
});
