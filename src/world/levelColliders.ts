// The physical half of a level. Headless, so sim tests use the real geometry.
import { Euler, MathUtils, Quaternion, Vector3 } from 'three';
import { Layer } from '../physics/collisionGroups';
import type { PhysicsWorld } from '../physics/PhysicsWorld';
import type { LevelData, Solid, Vec3 } from './levelTypes';

export function solidRotation(solid: Solid, out: Quaternion): Quaternion {
  const [x, y, z] = solid.rotation ?? [0, 0, 0];
  const euler = new Euler(MathUtils.degToRad(x), MathUtils.degToRad(y), MathUtils.degToRad(z));
  return out.setFromEuler(euler);
}

const vector = (v: Vec3) => new Vector3(v[0], v[1], v[2]);

export function addLevelColliders(level: LevelData, physics: PhysicsWorld): void {
  const rotation = new Quaternion();
  for (const solid of level.solids) {
    solidRotation(solid, rotation);
    physics.addBox(vector(solid.center), vector(solid.size), rotation, Layer.WORLD);
  }
  const { width, height } = level.lampPost;
  const size = new Vector3(width, height, width);
  for (const { x, z } of level.lampPosts) {
    physics.addBox(new Vector3(x, height / 2, z), size, rotation.identity(), Layer.CAMERA_IGNORE);
  }
  physics.step(); // makes the colliders visible to queries
}
