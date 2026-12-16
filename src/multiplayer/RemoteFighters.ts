import { Group, Vector3, type Scene } from 'three';
import { inputSection } from '../config/sections/input';
import { TuningStore } from '../config/TuningStore';
import { EventBus } from '../core/EventBus';
import type { GameEvents } from '../core/events';
import { angleDelta } from '../core/math';
import { registerMovementTuning } from '../fighters/createFighter';
import type { CharacterPresenter, FighterDefinition } from '../fighters/types';
import { createSnapshot } from '../movement/snapshot';
import type { PoseId } from '../movement/types';
import { UPDATE_INTERVAL_MS, type FighterState, type LobbyPlayer } from './protocol';

const BLEND_TIME = UPDATE_INTERVAL_MS / 1000;
const SNAP_DISTANCE = 10;

class RemoteFighter {
  private readonly root = new Group();
  private readonly presenter: CharacterPresenter;
  private readonly snapshot = createSnapshot();
  private readonly origin = new Vector3();
  private readonly target = new Vector3();
  private readonly attachment = new Vector3();
  private originYaw = 0;
  private targetYaw = 0;
  private blendElapsed = 0;
  private form: string | null = null;

  constructor(scene: Scene, readonly definition: FighterDefinition, state: FighterState) {
    const store = new TuningStore();
    const events = new EventBus<GameEvents>();
    const input = store.register(inputSection);
    const tuning = registerMovementTuning(definition, store, input);
    for (const section of definition.remotePresenterSections ?? []) {
      store.register(section, { owner: definition.id });
    }
    this.presenter = definition.createPresenter({ def: definition, events, store, tuning });
    this.root.add(this.presenter.root);
    scene.add(this.root);
    this.snapshot.position.fromArray(state.position);
    this.snapshot.facingYaw = state.yaw;
    this.receive(state);
    this.presenter.update(this.snapshot, 0);
  }

  receive(state: FighterState): void {
    const snap = this.snapshot;
    this.target.fromArray(state.position);
    if (snap.position.distanceToSquared(this.target) > SNAP_DISTANCE ** 2) snap.position.copy(this.target);
    this.origin.copy(snap.position);
    this.originYaw = snap.facingYaw;
    this.targetYaw = state.yaw;
    this.blendElapsed = 0;
    snap.velocity.fromArray(state.velocity);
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
    this.blendElapsed = Math.min(this.blendElapsed + dt, BLEND_TIME);
    const alpha = this.blendElapsed / BLEND_TIME;
    snap.position.lerpVectors(this.origin, this.target, alpha);
    snap.facingYaw = this.originYaw + angleDelta(this.originYaw, this.targetYaw) * alpha;
    snap.timeInState += dt;
    this.presenter.update(snap, dt);
  }

  dispose(): void {
    this.root.removeFromParent();
    this.presenter.dispose();
  }
}

export class RemoteFighters {
  private readonly remotes = new Map<string, RemoteFighter>();
  private readonly definitions: ReadonlyMap<string, FighterDefinition>;

  constructor(private readonly scene: Scene, fighters: FighterDefinition[]) {
    this.definitions = new Map(fighters.map((fighter) => [fighter.id, fighter]));
  }

  receive({ id, state }: LobbyPlayer): void {
    if (!state) return;
    const definition = this.definitions.get(state.fighter);
    if (!definition) return;
    const existing = this.remotes.get(id);
    if (existing?.definition === definition) {
      existing.receive(state);
      return;
    }
    this.remove(id);
    this.remotes.set(id, new RemoteFighter(this.scene, definition, state));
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
