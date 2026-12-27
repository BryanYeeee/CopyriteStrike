import type { InstancedMesh } from 'three';

/** Finish a particle batch after writing its live matrices contiguously from slot zero.
 * Three uploads dirty attributes even for a zero-count draw if the mesh is visible. */
export function publishInstances(mesh: InstancedMesh): void {
  mesh.visible = mesh.count > 0;
  if (!mesh.visible) return;
  const matrices = mesh.instanceMatrix;
  matrices.clearUpdateRanges();
  matrices.addUpdateRange(0, mesh.count * matrices.itemSize);
  matrices.needsUpdate = true;
}
