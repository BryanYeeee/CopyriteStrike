import { Matrix4, Vector3 } from 'three';
import { expect, it } from 'vitest';
import { Cracks } from './Cracks';

it('draws only the cracks that are open, flat on the ground where they were made', () => {
  const cracks = new Cracks();
  cracks.open(20, 0, 5, 1.4, false);
  cracks.update(1 / 60);
  expect(cracks.mesh.visible).toBe(true);
  const matrix = new Matrix4(), at = new Vector3(), scale = new Vector3();
  let drawn = 0;
  for (let i = 0; i < cracks.mesh.count; i++) {
    cracks.mesh.getMatrixAt(i, matrix);
    scale.setFromMatrixScale(matrix);
    if (scale.x * scale.z < 1e-9) continue;
    drawn++;
    expect(at.setFromMatrixPosition(matrix).distanceTo(new Vector3(20, 0, 5))).toBeLessThan(1.5);
    expect(scale.y).toBeLessThan(0.05);
  }
  expect(drawn).toBeGreaterThan(0);
  cracks.dispose();
});
