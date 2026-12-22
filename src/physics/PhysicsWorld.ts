// Every Rapier call lives in src/physics, because its API changes between versions.
import RAPIER from '@dimforge/rapier3d-compat';
import { Quaternion, Vector3 } from 'three';
import { SIM_DT } from '../core/constants';
import { interactionGroups } from './collisionGroups';

export interface Hit {
  distance: number;
  collider: number | null;
  readonly normal: Vector3;
}

export function createHit(): Hit {
  return { distance: 0, collider: null, normal: new Vector3() };
}

/** What gameplay code may ask of the world. */
export interface PhysicsQueries {
  raycast(origin: Vector3, dir: Vector3, maxDistance: number, mask: number, out: Hit, exclude?: number | null): boolean;
  castSphere(
    origin: Vector3, radius: number, dir: Vector3, maxDistance: number, mask: number, out: Hit,
  ): boolean;
}

const IDENTITY = new Quaternion();
/** Longest side of one static cuboid (m). */
const MAX_COLLIDER_EXTENT = 80;

export class PhysicsWorld implements PhysicsQueries {
  private edits: (() => void)[] = [];

  queueEdit(edit: () => void): void { this.edits.push(edit); }

  flushEdits(): void {
    if (!this.edits.length) return;
    const edits = this.edits;
    this.edits = [];
    for (const edit of edits) edit();
  }

  refreshQueries(): void { this.step(); }

  /** For other files in src/physics only. */
  readonly raw: RAPIER.World;
  private readonly ray = new RAPIER.Ray({ x: 0, y: 0, z: 0 }, { x: 0, y: -1, z: 0 });
  private ball = new RAPIER.Ball(0.25);

  /** RAPIER.init() must have resolved. */
  constructor() {
    // No gravity: the motor applies its own.
    this.raw = new RAPIER.World({ x: 0, y: 0, z: 0 });
    this.raw.timestep = SIM_DT;
  }

  addCylinder(center: Vector3, height: number, radius: number, layer: number): void {
    this.raw.createCollider(RAPIER.ColliderDesc.cylinder(height / 2, radius)
      .setTranslation(center.x, center.y, center.z)
      .setCollisionGroups(interactionGroups(layer, 0xffff)));
  }

  /**
   * Adds a static cuboid. Call `step` once after building so queries see it.
   * Very large boxes are tiled: Rapier's f32 shape casts lose precision against them, and the
   * character slowly sinks through.
   */
  addBox(center: Vector3, size: Vector3, rotation: Quaternion, layer: number): void {
    this.addRemovableBox(center, size, rotation, layer);
  }

  /** Caller batches additions/removals and refreshes queries once before movement. */
  addRemovableBox(center: Vector3, size: Vector3, rotation: Quaternion, layer: number): () => void {
    const parts: RAPIER.Collider[] = [];
    const nx = Math.ceil(size.x / MAX_COLLIDER_EXTENT);
    const ny = Math.ceil(size.y / MAX_COLLIDER_EXTENT);
    const nz = Math.ceil(size.z / MAX_COLLIDER_EXTENT);
    const tile = new Vector3(size.x / nx, size.y / ny, size.z / nz);
    const offset = new Vector3();
    for (let i = 0; i < nx; i++) {
      for (let j = 0; j < ny; j++) {
        for (let k = 0; k < nz; k++) {
          offset.set(i + 0.5, j + 0.5, k + 0.5).multiply(tile).addScaledVector(size, -0.5);
          offset.applyQuaternion(rotation).add(center);
          parts.push(this.raw.createCollider(
            RAPIER.ColliderDesc.cuboid(tile.x / 2, tile.y / 2, tile.z / 2)
              .setTranslation(offset.x, offset.y, offset.z)
              .setRotation(rotation)
              .setCollisionGroups(interactionGroups(layer, 0xffff)),
          ));
        }
      }
    }
    return () => {
      for (const part of parts) this.raw.removeCollider(part, false);
      parts.length = 0;
    };
  }

  step(): void {
    this.raw.step();
  }

  /** `dir` must be unit length. */
  raycast(origin: Vector3, dir: Vector3, maxDistance: number, mask: number, out: Hit, exclude?: number | null): boolean {
    const { ray } = this;
    ray.origin.x = origin.x;
    ray.origin.y = origin.y;
    ray.origin.z = origin.z;
    ray.dir.x = dir.x;
    ray.dir.y = dir.y;
    ray.dir.z = dir.z;
    const hit = this.raw.castRayAndGetNormal(
      this.ray, maxDistance, true, undefined, interactionGroups(0xffff, mask),
      exclude != null ? this.raw.getCollider(exclude) : undefined,
    );
    if (!hit) return false;
    out.collider = hit.collider.handle;
    out.distance = hit.timeOfImpact;
    out.normal.set(hit.normal.x, hit.normal.y, hit.normal.z);
    return true;
  }

  /** Sweeps a sphere; `distance` is how far its centre travels before touching. */
  castSphere(
    origin: Vector3, radius: number, dir: Vector3, maxDistance: number, mask: number, out: Hit,
  ): boolean {
    if (this.ball.radius !== radius) this.ball = new RAPIER.Ball(radius);
    const hit = this.raw.castShape(
      origin, IDENTITY, dir, this.ball, 0, maxDistance, true,
      undefined, interactionGroups(0xffff, mask),
    );
    if (!hit) return false;
    out.collider = hit.collider.handle;
    out.distance = hit.time_of_impact;
    out.normal.set(hit.normal1.x, hit.normal1.y, hit.normal1.z);
    return true;
  }
}
