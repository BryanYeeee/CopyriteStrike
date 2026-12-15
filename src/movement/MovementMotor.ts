// The shared character motor: one pipeline, a registry of states (docs/movement-system.md §2).
import { MathUtils, Vector3 } from 'three';
import type { EventBus } from '../core/EventBus';
import type { GameEvents } from '../core/events';
import type { CharacterBody, Profile } from '../physics/CharacterBody';
import { createHit } from '../physics/PhysicsWorld';
import type { MovementIntents } from './intents';
import { copySnapshot, createSnapshot, interpolateSnapshot } from './snapshot';
import type { MovementTuningSet } from './tuning';
import type {
  GroundInfo, MotorApi, MotorContext, MotorSnapshot, MovementState,
} from './types';

/** Normals flatter than this count as walls for velocity projection. */
const WALL_NORMAL_Y = 0.7;
const BLOCKED_EPSILON = 1e-4;
/** Walls are vertical; a contact tilted up more than this is an edge or a slope. */
const EDGE_NORMAL_Y = 0.05;

const _desired = new Vector3();
const _horizontal = new Vector3();

export class MovementMotor implements MotorApi, MotorContext {
  readonly velocity = new Vector3();
  facingYaw = 0;
  readonly ground: GroundInfo = {
    grounded: false, normal: new Vector3(0, 1, 0), slopeDeg: 0,
    justLanded: false, leftGround: false, impactSpeed: 0, timeSinceGrounded: 0,
  };
  headBlocked = false;
  measuredVy = 0;
  intents!: MovementIntents;
  simTime = 0;
  timeInState = 0;
  airJumpsLeft = 0;
  attachPoint: Vector3 | null = null;
  emit: EventBus<GameEvents>['emit'];

  private readonly states = new Map<string, MovementState>();
  private current!: MovementState;
  private next: { id: string; payload?: unknown } | null = null;
  private request: { id: string; payload?: unknown } | null = null;
  private readonly desired = new Vector3();
  private hasDesired = false;
  private readonly probeHit = createHit();
  private readonly surfaceHit = createHit();
  private previous = createSnapshot();
  private latest = createSnapshot();
  private readonly interpolated = createSnapshot();

  constructor(
    readonly character: CharacterBody,
    readonly tuning: MovementTuningSet,
    events: EventBus<GameEvents>,
  ) {
    this.emit = events.emit.bind(events);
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
    this.request = { id, payload };
  }

  transition(id: string, payload?: unknown): void {
    this.next = { id, payload };
  }

  setDesiredMove(move: Vector3): void {
    this.desired.copy(move);
    this.hasDesired = true;
  }

  addVelocity(dv: Vector3): void {
    this.velocity.add(dv);
  }

  teleport(position: Vector3, keepVelocity = false): void {
    this.character.teleport(position);
    if (!keepVelocity) this.velocity.set(0, 0, 0);
    this.writeSnapshot(this.latest);
    copySnapshot(this.latest, this.previous); // no streak through the world
  }

  /** Spawn or respawn: at rest, in the air, everything refilled. */
  reset(position: Vector3, facingYaw: number): void {
    this.current?.exit(this, 'air');
    this.next = this.request = null;
    this.current = this.states.get('air')!;
    this.velocity.set(0, 0, 0);
    this.facingYaw = facingYaw;
    this.airJumpsLeft = this.tuning.air.maxAirJumps;
    this.attachPoint = null;
    this.headBlocked = false;
    this.measuredVy = 0;
    this.timeInState = 0;
    this.ground.grounded = false;
    this.ground.timeSinceGrounded = Infinity;
    this.character.setProfile('standing');
    this.teleport(position);
  }

  tick(intents: MovementIntents, dt: number): void {
    this.intents = intents;

    if (this.request) this.resolveRequest();
    this.current.update(this, dt);
    this.applyTransition();
    this.applyProfile();
    this.move(dt);
    this.probeGround(dt);
    this.current.postMove(this, dt);
    this.applyTransition();

    this.simTime += dt;
    this.timeInState += dt;
    [this.previous, this.latest] = [this.latest, this.previous];
    this.writeSnapshot(this.latest);
  }

  interpolate(alpha: number): MotorSnapshot {
    return interpolateSnapshot(this.previous, this.latest, alpha, this.interpolated);
  }

  private resolveRequest(): void {
    const { id, payload } = this.request!;
    this.request = null;
    const target = this.states.get(id);
    if (!target || this.current.canBeInterrupted?.(id) === false) return;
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

    // Skipping the snap at speed lets ramps launch instead of gluing to the crest.
    const snap = state.snapToGround && this.measuredVy <= this.tuning.collision.rampLaunchMinSpeed;
    this.character.move(_desired, snap, state.snapToGround);

    this.ground.impactSpeed = Math.max(0, -this.velocity.y);
    if (state.collisionResponse === 'displacement') {
      this.velocity.copy(this.character.applied).divideScalar(dt);
      return;
    }
    const { normals, normalCount, applied } = this.character;
    const climbed = applied.y > Math.max(0, _desired.y) + BLOCKED_EPSILON;
    for (let i = 0; i < normalCount; i++) {
      const n = normals[i]!;
      if (n.y < -WALL_NORMAL_Y && this.velocity.y > 0) this.velocity.y = 0; // ceiling bonk
      if (Math.abs(n.y) >= WALL_NORMAL_Y) continue;
      // A tilted contact we rode up over is a step edge, not a wall.
      if (climbed && n.y > EDGE_NORMAL_Y) continue;
      // Only remove velocity the wall really stopped: a curb that was stepped over stays.
      _horizontal.set(n.x, 0, n.z).normalize();
      if (applied.dot(_horizontal) <= _desired.dot(_horizontal) + BLOCKED_EPSILON) continue;
      const into = this.velocity.dot(n);
      if (into < 0) this.velocity.addScaledVector(n, -into);
    }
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
    s.slopeDeg = this.ground.slopeDeg;
    s.profile = this.character.profile;
    s.headBlocked = this.headBlocked;
    s.airJumpsLeft = this.airJumpsLeft;
    s.sprintHeld = this.intents?.sprintHeld ?? false;
    s.sprintConfirmed = this.intents?.sprintConfirmed ?? false;
    s.attachPoint = this.attachPoint;
  }
}
