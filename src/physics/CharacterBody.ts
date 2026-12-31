// Kinematic capsule + Rapier's character controller (collide-and-slide only).
import RAPIER from '@dimforge/rapier3d-compat';
import { MathUtils, Quaternion, Vector3 } from 'three';
import { FOOTING, interactionGroups, Layer } from './collisionGroups';
import type { Hit, PhysicsWorld } from './PhysicsWorld';

export type Profile = 'standing' | 'low';

export interface BodyDimensions {
  radius: number;
  standingHeight: number;
  lowHeight: number;
}

/** Live collision tuning, read on every move. */
export interface KccTuning {
  readonly maxWalkableSlope: number;
  readonly stepHeight: number;
  readonly snapDistance: number;
}

const SKIN = 0.02;
const MIN_STEP_WIDTH = 0.2;
/** The snap cast is this much slimmer than the body, so walls it touches don't count. */
const SNAP_INSET = 0.005;
/** Upward movement in one tick above which there is no snap (m). */
const RISING = 1e-3;
const MAX_COLLISIONS = 8;
const IDENTITY = new Quaternion();
const DOWN = new Vector3(0, -1, 0);
const GROUPS = interactionGroups(Layer.CHARACTER, FOOTING);
const PLAYER_GROUPS = interactionGroups(Layer.CHARACTER, FOOTING | Layer.REMOTE_PLAYER);
const _origin = new Vector3();

export class CharacterBody {
  /** Feet. Authoritative; the Rapier body mirrors it. */
  readonly position = new Vector3();
  profile: Profile = 'standing';
  /** Result of the last move. */
  readonly applied = new Vector3();
  readonly normals = Array.from({ length: MAX_COLLISIONS }, () => new Vector3());
  normalCount = 0;

  private readonly body: RAPIER.RigidBody;
  private readonly collider: RAPIER.Collider;
  private readonly controller: RAPIER.KinematicCharacterController;
  private standingShape: RAPIER.Capsule;
  private probeShape: RAPIER.Ball;
  private snapShape: RAPIER.Ball;
  /** The current size: the definition's, or a temporary one from `resize`. */
  private dims: BodyDimensions;
  private collision: RAPIER.CharacterCollision | undefined;

  constructor(
    private readonly world: PhysicsWorld,
    private readonly base: BodyDimensions,
    private readonly tuning: KccTuning,
    private readonly blocksOnPlayers = false,
  ) {
    this.dims = { ...base };
    const { radius, standingHeight } = base;
    this.body = world.raw.createRigidBody(RAPIER.RigidBodyDesc.kinematicPositionBased());
    this.collider = world.raw.createCollider(
      RAPIER.ColliderDesc.capsule(standingHeight / 2 - radius, radius)
        .setTranslation(0, standingHeight / 2, 0)
        .setCollisionGroups(interactionGroups(Layer.CHARACTER, 0xffff)),
      this.body,
    );
    this.controller = world.raw.createCharacterController(SKIN);
    this.controller.setUp({ x: 0, y: 1, z: 0 });
    this.controller.setApplyImpulsesToDynamicBodies(false);
    // Slightly slimmer than the body, so touching a wall doesn't block standing up.
    this.standingShape = new RAPIER.Capsule(standingHeight / 2 - radius, radius - 0.01);
    this.probeShape = new RAPIER.Ball(radius * 0.9);
    this.snapShape = new RAPIER.Ball(radius - SNAP_INSET);
  }

  get colliderHandle(): number { return this.collider.handle; }

  /** The body's size right now. */
  get dimensions(): Readonly<BodyDimensions> {
    return this.dims;
  }

  get height(): number {
    const { standingHeight, lowHeight } = this.dimensions;
    return this.profile === 'standing' ? standingHeight : lowHeight;
  }

  /** Collide-and-slide by `desired`. Snap and autostep are for grounded states. */
  move(desired: Vector3, snap: boolean, autostep: boolean): void {
    const { controller, tuning } = this;
    const slope = MathUtils.degToRad(tuning.maxWalkableSlope);
    controller.setMaxSlopeClimbAngle(slope);
    controller.setMinSlopeSlideAngle(slope);
    if (autostep && tuning.stepHeight > 0) {
      controller.enableAutostep(tuning.stepHeight, MIN_STEP_WIDTH, false);
    } else controller.disableAutostep();
    controller.computeColliderMovement(this.collider, desired, undefined, this.movementGroups);
    const movement = controller.computedMovement();
    this.applied.set(movement.x, movement.y, movement.z);

    this.normalCount = 0;
    const count = Math.min(controller.numComputedCollisions(), MAX_COLLISIONS);
    for (let i = 0; i < count; i++) {
      this.collision = controller.computedCollision(i, this.collision) ?? undefined;
      const n = this.collision?.normal1;
      if (n) this.normals[this.normalCount++]!.set(n.x, n.y, n.z);
    }

    this.position.add(this.applied);
    // Never pull back a capsule that is riding up a step or a slope.
    if (snap && tuning.snapDistance > 0 && this.applied.y <= RISING) this.snapDown(slope);
    this.sync();
  }

  private get movementGroups(): number { return this.blocksOnPlayers ? PLAYER_GROUPS : GROUPS; }

  /** Call `canStand` first when going from low to standing. */
  setProfile(profile: Profile): void {
    if (profile === this.profile) return;
    this.profile = profile;
    const half = this.height / 2;
    this.collider.setHalfHeight(half - this.dimensions.radius);
    this.collider.setTranslationWrtParent({ x: 0, y: half, z: 0 });
    this.world.raw.propagateModifiedBodyPositionsToColliders();
  }

  canStand(): boolean {
    _origin.copy(this.position).y += this.dimensions.standingHeight / 2;
    return !this.world.raw.intersectionWithShape(
      _origin, IDENTITY, this.standingShape, undefined, this.movementGroups,
    );
  }

  /** Whether a standing capsule of `dims` fits where he stands. */
  fits(dims: Readonly<BodyDimensions>): boolean {
    _origin.copy(this.position).y += dims.standingHeight / 2;
    const shape = new RAPIER.Capsule(dims.standingHeight / 2 - dims.radius, dims.radius - 0.01);
    return !this.world.raw.intersectionWithShape(_origin, IDENTITY, shape, undefined, this.movementGroups);
  }

  /** Changes the body's size, feet fixed. Test with `fits` first. Null restores the definition's. */
  resize(dims: Readonly<BodyDimensions> | null): void {
    const next = dims ?? this.base;
    if (next.radius === this.dims.radius && next.standingHeight === this.dims.standingHeight &&
      next.lowHeight === this.dims.lowHeight) return;
    this.dims.radius = next.radius;
    this.dims.standingHeight = next.standingHeight;
    this.dims.lowHeight = next.lowHeight;
    const { radius, standingHeight } = this.dims;
    const half = this.height / 2;
    this.collider.setRadius(radius);
    this.collider.setHalfHeight(half - radius);
    this.collider.setTranslationWrtParent({ x: 0, y: half, z: 0 });
    this.standingShape = new RAPIER.Capsule(standingHeight / 2 - radius, radius - 0.01);
    this.probeShape = new RAPIER.Ball(radius * 0.9);
    this.snapShape = new RAPIER.Ball(radius - SNAP_INSET);
    this.world.raw.propagateModifiedBodyPositionsToColliders();
  }

  /** Sphere cast down from the bottom cap, reaching `distance` below the feet. */
  probeGround(distance: number, out: Hit): boolean {
    const { radius } = this.dimensions;
    _origin.copy(this.position).y += radius;
    const travel = distance + radius - this.probeShape.radius;
    const hit = this.world.raw.castShape(
      _origin, IDENTITY, DOWN, this.probeShape, 0, travel, true, undefined, GROUPS,
    );
    if (!hit) return false;
    out.collider = hit.collider.handle;
    out.distance = hit.time_of_impact;
    out.normal.set(hit.normal1.x, hit.normal1.y, hit.normal1.z);
    return true;
  }

  /** The face normal of the surface straight below, without the sphere's edge rounding. */
  surfaceBelow(reach: number, out: Hit): boolean {
    _origin.copy(this.position).y += this.dimensions.radius;
    return this.world.raycast(_origin, DOWN, this.dimensions.radius + reach, FOOTING, out);
  }

  teleport(position: Vector3): void {
    this.position.copy(position);
    this.sync();
  }

  setEnabled(enabled: boolean): void {
    this.body.setEnabled(enabled);
    this.world.refreshQueries();
  }

  dispose(): void {
    this.world.raw.removeRigidBody(this.body);
    this.world.raw.removeCharacterController(this.controller);
  }

  /**
   * Lowers onto walkable ground within reach. Rapier's own snap only engages for a capsule that
   * already touches down, which leaves a just-landed one hovering on downhill slopes.
   */
  private snapDown(maxSlope: number): void {
    const { radius } = this.dimensions;
    _origin.copy(this.position).y += radius;
    const hit = this.world.raw.castShape(
      _origin, IDENTITY, DOWN, this.snapShape, 0, this.tuning.snapDistance + SKIN + SNAP_INSET,
      true, undefined, GROUPS,
    );
    if (!hit || hit.normal1.y < Math.cos(maxSlope)) return;
    const drop = hit.time_of_impact - SKIN - SNAP_INSET;
    if (drop <= 0) return;
    this.position.y -= drop;
    this.applied.y -= drop;
  }

  /** The next query starts from the collider, so move it now rather than at a world step. */
  private sync(): void {
    this.body.setTranslation(this.position, false);
    this.world.raw.propagateModifiedBodyPositionsToColliders();
  }
}
