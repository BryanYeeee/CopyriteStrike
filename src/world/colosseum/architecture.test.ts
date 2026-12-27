import { Frustum, InstancedMesh, Matrix4, PerspectiveCamera, Scene, ShaderMaterial } from 'three';
import { expect, it } from 'vitest';
import { buildArchitecture } from './architecture';

it('culls distant details outside the view while preserving the whole bowl across a turn', () => {
  const scene = new Scene();
  const mat = new ShaderMaterial();
  buildArchitecture(scene, {
    stone: mat, trim: mat, bronze: mat, cloth: mat,
  });
  const camera = new PerspectiveCamera(72, 16 / 9, 0.1, 1500);
  camera.position.set(0, 4, 0);
  const meshes = scene.children.filter((m): m is InstancedMesh => m instanceof InstancedMesh);
  const visible = new Set<InstancedMesh>();
  const triangles = (m: InstancedMesh) => m.count * m.geometry.index!.count / 3;
  const total = meshes.reduce((sum, m) => sum + triangles(m), 0);
  for (let i = 0; i < 8; i++) {
    camera.rotation.y = i * Math.PI / 4;
    camera.updateMatrixWorld();
    const frustum = new Frustum().setFromProjectionMatrix(
      new Matrix4().multiplyMatrices(camera.projectionMatrix, camera.matrixWorldInverse),
    );
    let drawn = 0;
    for (const mesh of meshes) {
      if (!frustum.intersectsObject(mesh)) continue;
      visible.add(mesh);
      drawn += triangles(mesh);
    }
    expect(drawn).toBeLessThan(total * 0.85);
  }
  expect(visible.size).toBe(meshes.length);
});
