import { Group, Vector3, type Scene } from 'three';
import type { Projectile } from '../combat/Projectiles';
import { inputSection } from '../config/sections/input';
import { TuningStore } from '../config/TuningStore';
import { EventBus } from '../core/EventBus';
import type { GameEvents } from '../core/events';
import { angleDelta } from '../core/math';
import { registerMovementTuning } from '../fighters/createFighter';
import type { CharacterPresenter, FighterDefinition, RemoteAbilityEffects } from '../fighters/types';
import { createSnapshot } from '../movement/snapshot';
import type { PoseId } from '../movement/types';
import type { PhysicsWorld } from '../physics/PhysicsWorld';
import { RemoteCapsule } from '../physics/RemoteCapsule';
import type { VfxTuning } from '../vfx/tuning';
import { WORLD_EFFECTS, type EffectEvent } from './effectProtocol';
import { UPDATE_INTERVAL_MS, type FighterState, type LobbyPlayer } from './protocol';

const BLEND_TIME = UPDATE_INTERVAL_MS / 1000;
const SNAP_DISTANCE = 10;

class RemoteFighter {
  private readonly root = new Group();
  readonly events = new EventBus<GameEvents>();
  private readonly capsule: RemoteCapsule;
  private radius: number;
  private height: number;
  private readonly presenter: CharacterPresenter;
  private readonly effects?: RemoteAbilityEffects;
  private readonly snapshot = createSnapshot();
  private readonly origin = new Vector3();
  private readonly target = new Vector3();
  private readonly attachment = new Vector3();
  private originYaw = 0;
  private targetYaw = 0;
  private blendElapsed = 0;
  private blendTime = BLEND_TIME;
  private form: string | null = null;

  constructor(
    scene: Scene, physics: PhysicsWorld, vfx: VfxTuning, readonly definition: FighterDefinition, state: FighterState,
  ) {
    const store = new TuningStore();
    const input = store.register(inputSection);
    const tuning = registerMovementTuning(definition, store, input);
    for (const section of definition.remotePresenterSections ?? []) {
      store.register(section, { owner: definition.id });
    }
    const context = { def: definition, events: this.events, store, tuning };
    this.presenter = definition.createPresenter(context);
    this.effects = definition.createRemoteEffects?.(context, vfx);
    this.root.add(this.presenter.root);
    if (this.effects) this.root.add(this.effects.root);
    scene.add(this.root);
    this.snapshot.position.fromArray(state.position);
    this.snapshot.facingYaw = state.yaw;
    this.radius = state.radius;
    this.height = state.height;
    this.capsule = new RemoteCapsule(physics, this.snapshot.position, this.radius, this.height);
    this.receive(state);
    this.presenter.update(this.snapshot, 0);
  }

  receive(state: FighterState, stride = 1): void {
    this.blendTime = BLEND_TIME * stride;
    const snap = this.snapshot;
    this.target.fromArray(state.position);
    if (snap.position.distanceToSquared(this.target) > (SNAP_DISTANCE * stride) ** 2) snap.position.copy(this.target);
    this.origin.copy(snap.position);
    this.originYaw = snap.facingYaw;
    this.targetYaw = state.yaw;
    this.blendElapsed = 0;
    snap.velocity.fromArray(state.velocity);
    snap.aimDir.fromArray(state.aim);
    this.radius = state.radius;
    this.height = state.height;
    snap.pose = state.pose as PoseId;
    if (snap.stateId !== state.state) snap.timeInState = 0;
    snap.stateId = state.state;
    snap.stateProgress = state.progress;
    snap.grounded = state.grounded;
    snap.attachPoint = state.attach ? this.attachment.fromArray(state.attach) : null;
    if (this.form !== state.form) {
      this.form = state.form;
      this.presenter.setRemoteForm?.(state.form);
    }
  }

  update(dt: number): void {
    const snap = this.snapshot;
    this.blendElapsed = Math.min(this.blendElapsed + dt, this.blendTime);
    const alpha = this.blendElapsed / this.blendTime;
    snap.position.lerpVectors(this.origin, this.target, alpha);
    snap.facingYaw = this.originYaw + angleDelta(this.originYaw, this.targetYaw) * alpha;
    snap.timeInState += dt;
    this.capsule.update(snap.position, this.radius, this.height);
    this.presenter.update(snap, dt);
    this.effects?.update({ presenter: this.presenter, snapshot: snap, alpha: 1 }, dt);
  }

  projectile(id: string, shot: Projectile): void {
    this.effects?.projectile?.(id, shot);
  }

  dispose(): void {
    this.root.removeFromParent();
    this.presenter.dispose();
    this.effects?.dispose();
    this.capsule.dispose();
  }
}

export class RemoteFighters {
  get hasPlayers(): boolean { return this.remotes.size > 0; }

  private readonly remotes = new Map<string, RemoteFighter>();
  private readonly definitions: ReadonlyMap<string, FighterDefinition>;

  constructor(
    private readonly scene: Scene, private readonly physics: PhysicsWorld,
    private readonly vfx: VfxTuning, fighters: FighterDefinition[],
  ) {
    this.definitions = new Map(fighters.map((fighter) => [fighter.id, fighter]));
  }

  receive({ id, state, look }: LobbyPlayer, stride = 1): void {
    if (!state) return;
    const definition = this.definitions.get(state.fighter);
    if (!definition) return;
    const existing = this.remotes.get(id);
    if (existing?.definition === definition) {
      existing.receive(state, stride);
      return;
    }
    this.remove(id);
    const remote = new RemoteFighter(this.scene, this.physics, this.vfx, definition, state);
    this.remotes.set(id, remote);
    for (const effect of look ?? []) {
      if (effect.type !== 'shot' && effect.type !== 'shotEnd') this.effect(id, effect);
    }
  }

  effect(id: string, event: EffectEvent): void {
    if (WORLD_EFFECTS.some((type) => type === event.type)) return;
    this.remotes.get(id)?.events.emit(event.type, event.payload);
  }

  projectile(playerId: string, id: string, shot: Projectile): void {
    this.remotes.get(playerId)?.projectile(id, shot);
  }

  remove(id: string): void {
    this.remotes.get(id)?.dispose();
    this.remotes.delete(id);
  }

  clear(): void {
    for (const remote of this.remotes.values()) remote.dispose();
    this.remotes.clear();
  }

  update(dt: number): void {
    for (const remote of this.remotes.values()) remote.update(dt);
  }
}
