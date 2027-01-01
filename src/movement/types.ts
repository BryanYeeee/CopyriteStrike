// The motor's contracts (docs/movement-system.md §3).
import type { Vector3 } from 'three';
import type { EventBus } from '../core/EventBus';
import type { GameEvents } from '../core/events';
import type { BodyDimensions, Profile } from '../physics/CharacterBody';
import type { MovementIntents } from './intents';
import type { MovementTuningSet } from './tuning';

export type CorePoseId =
  | 'idle' | 'run' | 'sprint' | 'crouch' | 'jump' | 'doubleJump'
  | 'fall' | 'slide' | 'roll' | 'airRoll' | 'swing' | 'zip' | 'wallCrawl' | 'dropKick';

/** A fighter's own poses are namespaced: 'jchrist.ascend'. */
export type PoseId = CorePoseId | `${string}.${string}`;

export interface GroundInfo {
  grounded: boolean;
  readonly normal: Vector3;
  /** What she stands on; null in the air. */
  collider: number | null;
  slopeDeg: number;
  justLanded: boolean;
  leftGround: boolean;
  impactSpeed: number;
  timeSinceGrounded: number;
}

export interface WallInfo {
  touching: boolean;
  /** Horizontal, unit, out of the wall. Keeps the last one touched. */
  readonly normal: Vector3;
  timeSinceTouch: number;
}

/** Keys whose caption on the HUD follows context. */
export type HintAction = 'sprintDodge' | 'slide' | 'jump';

export interface MovementState {
  readonly id: string;
  /** What those keys do while this state runs, if not the usual. */
  readonly hints?: Partial<Record<HintAction, string>>;
  /** Allows snap-to-ground and autostep. */
  readonly snapToGround: boolean;
  readonly collisionResponse: 'project' | 'displacement';
  profile(ctx: MotorContext): Profile;
  canEnter?(ctx: MotorContext, payload?: unknown): boolean;
  canBeInterrupted?(byId: string): boolean;
  enter(ctx: MotorContext, from: string, payload?: unknown): void;
  update(ctx: MotorContext, dt: number): void;
  postMove(ctx: MotorContext, dt: number): void;
  exit(ctx: MotorContext, to: string): void;
  pose(ctx: MotorContext): PoseId;
  /** 0..1 for timed states, for presentation. */
  progress?(ctx: MotorContext): number;
}

export interface MotorContext {
  /** Mutable, world space. */
  readonly velocity: Vector3;
  facingYaw: number;
  /** Feet. */
  readonly position: Vector3;
  readonly ground: GroundInfo;
  readonly profile: Profile;
  readonly headBlocked: boolean;
  /** Rise rate of the surface last walked on, for ramp launches. */
  readonly measuredVy: number;
  readonly intents: MovementIntents;
  readonly moveSpeedScale: number;
  readonly tuning: MovementTuningSet;
  readonly body: BodyDimensions;
  readonly simTime: number;
  readonly timeInState: number;
  airJumpsLeft: number;
  airRollsLeft: number;
  /** What the last move ran into. */
  readonly wall: WallInfo;
  /** Set by tether-like states, read by presentation. */
  attachPoint: Vector3 | null;
  /** True if the state is registered and willing. */
  canEnter(id: string): boolean;
  transition(id: string, payload?: unknown): void;
  /** Displacement-mode states move by this instead of velocity·dt. */
  setDesiredMove(move: Vector3): void;
  emit: EventBus<GameEvents>['emit'];
}

export interface MotorSnapshot {
  readonly position: Vector3;
  readonly velocity: Vector3;
  readonly groundNormal: Vector3;
  groundCollider: number | null;
  facingYaw: number;
  stateId: string;
  pose: PoseId;
  stateProgress: number;
  timeInState: number;
  grounded: boolean;
  slopeDeg: number;
  profile: Profile;
  headBlocked: boolean;
  airJumpsLeft: number;
  airRollsLeft: number;
  wallTouching: boolean;
  readonly wallNormal: Vector3;
  /** Where the camera looks, for arm aiming. */
  readonly aimDir: Vector3;
  sprintHeld: boolean;
  sprintConfirmed: boolean;
  attachPoint: Vector3 | null;
  /** How fast whatever they stand on carries them (m/s), on top of `velocity`. */
  readonly carried: Vector3;
  /** From the interpolated position to the latest tick's (m). */
  readonly lag: Vector3;
}

export interface MotorApi {
  /** How far something they ride has moved them since their last tick (m). */
  readonly carriedStep: Readonly<Vector3>;
  /** World point carried by this movement state or ability into the snapshot. */
  attachPoint: Vector3 | null;
  /** The active movement values: the base set or a temporary profile. Read it at use time. */
  readonly tuning: MovementTuningSet;
  /** The body's current dimensions. */
  readonly body: Readonly<BodyDimensions>;
  readonly snapshot: Readonly<MotorSnapshot>;
  /** Whether a standing capsule of `dims` fits where he stands. */
  canResizeBody(dims: Readonly<BodyDimensions>): boolean;
  /** Resizes the capsule (null: the definition's body). False, and unchanged, if it doesn't fit. */
  resizeBody(dims: Readonly<BodyDimensions> | null): boolean;
  registerState(state: MovementState): void;
  /** Resolved at the start of this tick's motor.tick. */
  requestState(id: string, payload?: unknown): void;
  addVelocity(dv: Vector3): void;
  /** Collision-checked horizontal displacement for this ground tick only, without momentum. */
  addGroundMove(x: number, z: number): void;
  /** Faces this way at the end of the tick, whatever the state chose. */
  face(yaw: number): void;
  teleport(position: Vector3, keepVelocity?: boolean): void;
  /**
   * A temporary movement profile; null returns to the fighter's own. Air jumps and air rolls
   * are clamped to the new maximums, or refilled with `refill`.
   */
  useTuning(set: MovementTuningSet | null, opts?: { refill?: boolean }): void;
}
