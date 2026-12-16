import RAPIER from '@dimforge/rapier3d-compat';
import type { Quaternion, Vector3 } from 'three';
import { interactionGroups, Layer, SOLIDS } from './collisionGroups';
import type { Hit, PhysicsWorld } from './PhysicsWorld';

const groups = interactionGroups(0xffff, SOLIDS | Layer.CHARACTER);

export class TemporaryBox {
  private collider: RAPIER.Collider | null = null;
  private shape: RAPIER.Cuboid | null = null;

  constructor(private readonly world: PhysicsWorld) {}

  get handle(): number | null { return this.collider?.handle ?? null; }

  place(center: Vector3, size: Vector3, rotation: Quaternion): boolean {
    const shape = new RAPIER.Cuboid(size.x / 2, size.y / 2, size.z / 2);
    const occupied = this.world.raw.intersectionWithShape(
      center, rotation, shape, undefined, groups, this.collider ?? undefined,
    );
    if (occupied) return false;
    this.remove();
    this.shape = shape;
    this.collider = this.world.raw.createCollider(
      RAPIER.ColliderDesc.cuboid(shape.halfExtents.x, shape.halfExtents.y, shape.halfExtents.z)
        .setTranslation(center.x, center.y, center.z)
        .setRotation(rotation)
        .setCollisionGroups(interactionGroups(Layer.WORLD, 0xffff)),
    );
    this.world.refreshQueries();
    return true;
  }

  travel(center: Vector3, rotation: Quaternion, dir: Vector3, distance: number, contact: Hit): number {
    if (!this.collider || !this.shape) return 0;
    const hit = this.world.raw.castShape(
      center, rotation, dir, this.shape, 0, distance, true, undefined, groups, this.collider,
    );
    contact.collider = hit?.collider.handle ?? null;
    contact.distance = hit?.time_of_impact ?? distance;
    return hit ? Math.max(0, contact.distance - 0.035) : distance;
  }

  move(center: Vector3): void {
    this.collider?.setTranslation(center);
    this.world.refreshQueries();
  }

  remove(): void {
    if (!this.collider) return;
    this.world.raw.removeCollider(this.collider, false);
    this.collider = this.shape = null;
    this.world.refreshQueries();
  }
}
