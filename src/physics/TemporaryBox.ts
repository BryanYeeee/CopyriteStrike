import RAPIER from '@dimforge/rapier3d-compat';
import type { Quaternion, Vector3 } from 'three';
import { interactionGroups, Layer, SOLIDS } from './collisionGroups';
import type { Hit, PhysicsWorld } from './PhysicsWorld';

const groups = interactionGroups(0xffff, SOLIDS | Layer.CHARACTER);
const solidGroups = interactionGroups(0xffff, SOLIDS);

export class TemporaryBox {
  private collider: RAPIER.Collider | null = null;
  private shape: RAPIER.Cuboid | null = null;

  constructor(private readonly world: PhysicsWorld) {}

  get handle(): number | null { return this.collider?.handle ?? null; }

  place(center: Vector3, size: Vector3, rotation: Quaternion, ignoreCharacters = false): boolean {
    if (!this.fits(center, size, rotation, ignoreCharacters)) return false;
    this.spawn(center, size, rotation);
    return true;
  }

  /** Nothing in the way there. */
  fits(center: Vector3, size: Vector3, rotation: Quaternion, ignoreCharacters = false): boolean {
    const shape = new RAPIER.Cuboid(size.x / 2, size.y / 2, size.z / 2);
    return !this.world.raw.intersectionWithShape(
      center, rotation, shape, undefined, ignoreCharacters ? solidGroups : groups, this.collider ?? undefined,
    );
  }

  /** Puts it there, whatever it overlaps. */
  spawn(center: Vector3, size: Vector3, rotation: Quaternion): void {
    this.remove();
    this.shape = new RAPIER.Cuboid(size.x / 2, size.y / 2, size.z / 2);
    this.collider = this.world.raw.createCollider(
      RAPIER.ColliderDesc.cuboid(size.x / 2, size.y / 2, size.z / 2)
        .setTranslation(center.x, center.y, center.z)
        .setRotation(rotation)
        .setCollisionGroups(interactionGroups(Layer.WORLD, 0xffff)),
    );
    this.world.refreshQueries();
  }

  /** Characters' bodies pass through it; shots and casts still find it. */
  ghost(): void {
    this.collider?.setCollisionGroups(interactionGroups(Layer.WORLD, 0xffff & ~Layer.CHARACTER));
    this.world.refreshQueries();
  }

  /** Undoes `ghost`: bodies stand on it and bump it again. */
  solid(): void {
    this.collider?.setCollisionGroups(interactionGroups(Layer.WORLD, 0xffff));
    this.world.refreshQueries();
  }

  setRotation(rotation: Quaternion): void {
    this.collider?.setRotation(rotation);
    this.world.refreshQueries();
  }

  travel(center: Vector3, rotation: Quaternion, dir: Vector3, distance: number, contact: Hit,
    ignoreCharacters = false): number {
    if (!this.collider || !this.shape) return 0;
    const hit = this.world.raw.castShape(
      center, rotation, dir, this.shape, 0, distance, true, undefined, ignoreCharacters ? solidGroups : groups, this.collider,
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
