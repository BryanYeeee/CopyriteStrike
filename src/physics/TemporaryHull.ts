import RAPIER from '@dimforge/rapier3d-compat';
import type { Quaternion, Vector3 } from 'three';
import { interactionGroups, Layer } from './collisionGroups';
import type { PhysicsWorld } from './PhysicsWorld';

/** A convex-hull twin of TemporaryBox: solid ground that comes and goes. */
export class TemporaryHull {
  private collider: RAPIER.Collider | null = null;

  constructor(private readonly world: PhysicsWorld) {}

  get handle(): number | null { return this.collider?.handle ?? null; }

  /** `points` are x,y,z triples about `center`. False if they make no solid. */
  place(points: Float32Array, center: Vector3, rotation: Quaternion): boolean {
    const desc = RAPIER.ColliderDesc.convexHull(points);
    if (!desc) return false;
    this.remove();
    this.collider = this.world.raw.createCollider(
      desc.setTranslation(center.x, center.y, center.z)
        .setRotation(rotation)
        .setCollisionGroups(interactionGroups(Layer.WORLD, 0xffff)),
    );
    this.world.refreshQueries();
    return true;
  }

  remove(): void {
    if (!this.collider) return;
    this.world.raw.removeCollider(this.collider, false);
    this.collider = null;
    this.world.refreshQueries();
  }
}
