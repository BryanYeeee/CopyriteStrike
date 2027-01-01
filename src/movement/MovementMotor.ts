// The shared character motor: one pipeline, a registry of states (docs/movement-system.md §2).
import { MathUtils, Vector3 } from 'three';
import type { EventBus } from '../core/EventBus';
import type { GameEvents } from '../core/events';
import type { BodyDimensions, CharacterBody, Profile } from '../physics/CharacterBody';
import { createHit } from '../physics/PhysicsWorld';
import { readContacts } from './contacts';
import type { MovementIntents } from './intents';
import { copySnapshot, createSnapshot, interpolateSnapshot } from './snapshot';
import type { MovementTuningSet } from './tuning';
import type {
  GroundInfo, MotorApi, MotorContext, MotorSnapshot, MovementState, WallInfo,
} from './types';

const _desired = new Vector3();

export class MovementMotor implements MotorApi, MotorContext {
  readonly velocity = new Vector3();
  moveSpeedScale = 1;
  facingYaw = 0;
  private faceRequest: number | null = null;
  readonly ground: GroundInfo = {
    grounded: false, normal: new Vector3(0, 1, 0), collider: null, slopeDeg: 0,
    justLanded: false, leftGround: false, impactSpeed: 0, timeSinceGrounded: 0,
  };
  readonly wall: WallInfo = { touching: false, normal: new Vector3(0, 0, 1), timeSinceTouch: Infinity };
  headBlocked = false;
  measuredVy = 0;
  intents!: MovementIntents;
  simTime = 0;
  timeInState = 0;
  airJumpsLeft = 0;
  airRollsLeft = 0;
  attachPoint: Vector3 | null = null;
  readonly carriedStep = new Vector3();
  emit: EventBus<GameEvents>['emit'];

  private active: MovementTuningSet;
  private readonly states = new Map<string, MovementState>();
  private current!: MovementState;
  private next: { id: string; payload?: unknown } | null = null;
  private request: { id: string; payload?: unknown; forced?: boolean } | null = null;
  private readonly groundMove = new Vector3();
  private readonly desired = new Vector3();
  private hasDesired = false;
  private readonly probeHit = createHit();
  private readonly surfaceHit = createHit();
  private previous = createSnapshot();
  private latest = createSnapshot();
  private readonly interpolated = createSnapshot();

  constructor(
    readonly character: CharacterBody,
    /** The fighter's own movement values. */
    readonly baseTuning: MovementTuningSet,
    events: EventBus<GameEvents>,
  ) {
    this.emit = events.emit.bind(events);
    this.active = baseTuning;
  }

  /** The active movement values: the base set, or a temporary profile. Read it at use time. */
  get tuning(): MovementTuningSet {
    return this.active;
  }

  get position(): Vector3 {
    return this.character.position;
  }
  get body() {
    return this.character.dimensions;
  }
  get profile(): Profile {
    return this.character.profile;
  }
  get snapshot(): Readonly<MotorSnapshot> {
    return this.latest;
  }
  get stateId(): string {
    return this.current.id;
  }

  registerState(state: MovementState): void {
    this.states.set(state.id, state);
  }

  state<T extends MovementState>(id: string): T | undefined {
    return this.states.get(id) as T | undefined;
  }

  canEnter(id: string): boolean {
    const state = this.states.get(id);
    return !!state && state.canEnter?.(this) !== false;
  }

  requestState(id: string, payload?: unknown): void {
    if (!this.request?.forced) this.request = { id, payload };
  }

  requestForcedState(id: string, payload?: unknown): void {
    this.request = { id, payload, forced: true };
  }

  transition(id: string, payload?: unknown): void {
    this.next = { id, payload };
  }

  /** Whether a standing capsule of `dims` fits where he stands. */
  canResizeBody(dims: Readonly<BodyDimensions>): boolean {
    return this.character.fits(dims);
  }

  /** Resizes the capsule (null: back to the definition's). False, and nothing changes, if it doesn't fit. */
  resizeBody(dims: Readonly<BodyDimensions> | null): boolean {
    if (dims && !this.character.fits(dims)) return false;
    this.character.resize(dims);
    return true;
  }

  setDesiredMove(move: Vector3): void {
    this.desired.copy(move);
    this.hasDesired = true;
  }

  useTuning(set: MovementTuningSet | null, { refill = false }: { refill?: boolean } = {}): void {
    this.active = set ?? this.baseTuning;
    const { air, roll } = this.active;
    this.airJumpsLeft = refill ? air.maxAirJumps : Math.min(this.airJumpsLeft, air.maxAirJumps);
    this.airRollsLeft = refill ? roll.maxAirRolls : Math.min(this.airRollsLeft, roll.maxAirRolls);
  }

  addGroundMove(x: number, z: number): void {
    this.groundMove.x += x;
    this.groundMove.z += z;
  }

  addVelocity(dv: Vector3): void {
    this.velocity.add(dv);
  }

  face(yaw: number): void {
    this.faceRequest = yaw;
  }

  teleport(position: Vector3, keepVelocity = false): void {
    this.groundMove.set(0, 0, 0);
    this.character.teleport(position);
    if (!keepVelocity) this.velocity.set(0, 0, 0);
    this.writeSnapshot(this.latest);
    copySnapshot(this.latest, this.previous); // no streak through the world
  }

  /** Moves them with something they stand on, stopping at walls. It is not their own velocity. */
  carry(delta: Vector3): void {
    this.character.move(delta, false, false);
    this.carriedStep.add(this.character.applied);
  }

  /** Spawn or respawn: at rest, in the air, everything refilled. */
  reset(position: Vector3, facingYaw: number): void {
    this.current?.exit(this, 'air');
    this.active = this.baseTuning; // a temporary profile never survives a respawn
    this.next = this.request = null;
    this.faceRequest = null;
    this.current = this.states.get('air')!;
    this.velocity.set(0, 0, 0);
    this.facingYaw = facingYaw;
    this.airJumpsLeft = this.tuning.air.maxAirJumps;
    this.airRollsLeft = this.tuning.roll.maxAirRolls;
    this.wall.touching = false;
    this.wall.timeSinceTouch = Infinity;
    this.attachPoint = null;
    this.carriedStep.set(0, 0, 0);
    this.headBlocked = false;
    this.measuredVy = 0;
    this.timeInState = 0;
    this.ground.grounded = false;
    this.ground.timeSinceGrounded = Infinity;
    this.character.resize(null); // a temporary size never survives a respawn
    this.character.setProfile('standing');
    this.teleport(position);
  }

  tick(intents: MovementIntents, dt: number, constrain?: () => void, rooted = false): void {
    this.intents = intents;

    if (this.request) this.resolveRequest();
    this.current.update(this, dt);
    this.applyTransition();
    this.applyProfile();
    if (rooted) {
      // Stop gravity, rolls and state-specific displacement as well as locomotion.
      this.velocity.set(0, 0, 0);
      this.hasDesired = false;
      this.measuredVy = 0;
    } else {
      this.move(dt);
      constrain?.();
    }
    this.groundMove.set(0, 0, 0);
    this.probeGround(dt);
    this.current.postMove(this, dt);
    this.applyTransition();
    if (this.faceRequest !== null) {
      this.facingYaw = this.faceRequest;
      this.faceRequest = null;
    }

    this.simTime += dt;
    this.timeInState += dt;
    [this.previous, this.latest] = [this.latest, this.previous];
    this.writeSnapshot(this.latest);
    this.latest.carried.copy(this.carriedStep).divideScalar(dt);
    this.carriedStep.set(0, 0, 0);
  }

  interpolate(alpha: number): MotorSnapshot {
    return interpolateSnapshot(this.previous, this.latest, alpha, this.interpolated);
  }

  private resolveRequest(): void {
    const { id, payload, forced } = this.request!;
    this.request = null;
    const target = this.states.get(id);
    if (!target || (!forced && this.current.canBeInterrupted?.(id) === false)) return;
    if (target.canEnter?.(this, payload) === false) return;
    this.next = { id, payload };
    this.applyTransition();
  }

  private applyTransition(): void {
    if (!this.next) return;
    const { id, payload } = this.next;
    this.next = null;
    const state = this.states.get(id);
    if (!state || state === this.current) return;
    const from = this.current.id;
    this.current.exit(this, id);
    this.current = state;
    this.timeInState = 0;
    state.enter(this, from, payload);
    this.emit('movement:stateChanged', { from, to: id });
  }

  private applyProfile(): void {
    const wanted = this.current.profile(this);
    const { character } = this;
    // Going low is instant. Standing up needs room.
    if (wanted === 'low') character.setProfile('low');
    // Asked for or not, a low capsule with no room is blocked: no jumping under a ledge.
    this.headBlocked = character.profile === 'low' && !character.canStand();
    if (wanted === 'standing' && !this.headBlocked) character.setProfile('standing');
  }

  private move(dt: number): void {
    const state = this.current;
    if (this.hasDesired) _desired.copy(this.desired);
    else _desired.copy(this.velocity).multiplyScalar(dt);
    this.hasDesired = false;
    if (state.id === 'ground' && this.ground.grounded) _desired.add(this.groundMove);

    // Skipping the snap at speed lets ramps launch instead of gluing to the crest.
    const snap = state.snapToGround && this.measuredVy <= this.tuning.collision.rampLaunchMinSpeed;
    this.character.move(_desired, snap, state.snapToGround);

    this.ground.impactSpeed = Math.max(0, -this.velocity.y);
    const project = state.collisionResponse === 'project';
    if (!project) this.velocity.copy(this.character.applied).divideScalar(dt);
    readContacts(this.velocity, this.character, _desired, this.wall, project, dt);
  }

  private probeGround(dt: number): void {
    const c = this.tuning.collision;
    const g = this.ground;
    const was = g.grounded;
    const walkable = Math.cos(MathUtils.degToRad(c.maxWalkableSlope));
    const hit = this.character.probeGround(c.groundProbeDistance, this.probeHit);
    g.grounded =
      hit && this.probeHit.normal.y >= walkable && this.velocity.y <= c.groundedMaxUpSpeed;

    // The face normal drives slopes, so rounded contacts on curbs don't count as ramps.
    const surface = g.grounded && this.character.surfaceBelow(c.snapDistance, this.surfaceHit);
    if (surface && this.surfaceHit.normal.y >= walkable) {
      const n = g.normal.copy(this.surfaceHit.normal);
      this.measuredVy = -(n.x * this.velocity.x + n.z * this.velocity.z) / n.y;
    } else if (!g.grounded) {
      g.normal.set(0, 1, 0);
      if (!was) this.measuredVy = this.character.applied.y / dt;
    }
    g.collider = g.grounded ? this.probeHit.collider : null;
    g.slopeDeg = MathUtils.radToDeg(Math.acos(Math.min(1, g.normal.y)));
    g.justLanded = g.grounded && !was;
    g.leftGround = !g.grounded && was;
    g.timeSinceGrounded = g.grounded ? 0 : g.timeSinceGrounded + dt;
  }

  private writeSnapshot(s: MotorSnapshot): void {
    s.position.copy(this.position);
    s.velocity.copy(this.velocity);
    s.groundNormal.copy(this.ground.normal);
    s.facingYaw = this.facingYaw;
    s.stateId = this.current.id;
    s.pose = this.current.pose(this);
    s.stateProgress = this.current.progress?.(this) ?? 0;
    s.timeInState = this.timeInState;
    s.grounded = this.ground.grounded;
    s.groundCollider = this.ground.collider;
    s.slopeDeg = this.ground.slopeDeg;
    s.profile = this.character.profile;
    s.headBlocked = this.headBlocked;
    s.airJumpsLeft = this.airJumpsLeft;
    s.airRollsLeft = this.airRollsLeft;
    s.wallTouching = this.wall.touching;
    s.wallNormal.copy(this.wall.normal);
    if (this.intents) s.aimDir.copy(this.intents.cameraForward);
    s.sprintHeld = this.intents?.sprintHeld ?? false;
    s.sprintConfirmed = this.intents?.sprintConfirmed ?? false;
    s.attachPoint = this.attachPoint;
  }
}
