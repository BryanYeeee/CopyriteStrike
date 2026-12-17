import RAPIER from '@dimforge/rapier3d-compat';
import type { Vector3 } from 'three';
import { interactionGroups, Layer } from './collisionGroups';
import type { PhysicsWorld } from './PhysicsWorld';

/** Obstacle driven by a peer's interpolated feet position. */
export class RemoteCapsule {
  private readonly body: RAPIER.RigidBody;
  private readonly collider: RAPIER.Collider;
  private radius = 0;
  private height = 0;

  constructor(private readonly world: PhysicsWorld, feet: Vector3, radius: number, height: number) {
    this.body = world.raw.createRigidBody(RAPIER.RigidBodyDesc.kinematicPositionBased());
    this.collider = world.raw.createCollider(
      RAPIER.ColliderDesc.capsule(height / 2 - radius, radius)
        .setCollisionGroups(interactionGroups(Layer.REMOTE_PLAYER, Layer.CHARACTER)),
      this.body,
    );
    this.update(feet, radius, height);
  }

  update(feet: Vector3, radius: number, height: number): void {
    if (radius !== this.radius || height !== this.height) {
      this.radius = radius;
      this.height = height;
      this.collider.setShape(new RAPIER.Capsule(Math.max(0, height / 2 - radius), radius));
      this.collider.setTranslationWrtParent({ x: 0, y: height / 2, z: 0 });
    }
    this.body.setTranslation(feet, false);
  }

  dispose(): void {
    this.world.raw.removeRigidBody(this.body);
  }
}
