import RAPIER from '@dimforge/rapier3d-compat';
import { interactionGroups, Layer } from './collisionGroups';
import type { PhysicsWorld } from './PhysicsWorld';

export function addTerrain(world: PhysicsWorld, points: Float32Array, indices: Uint32Array) {
  const shape = RAPIER.ColliderDesc.trimesh(points, indices, RAPIER.TriMeshFlags.FIX_INTERNAL_EDGES);
  const collider = world.raw.createCollider(shape.setCollisionGroups(interactionGroups(Layer.WORLD, 0xffff)));
  return () => world.raw.removeCollider(collider, false);
}
