import { Vector3 } from 'three';
import type { CombatWorld } from '../combat/CombatWorld';
import type { TrainingDummy } from '../combat/dummy/TrainingDummy';
import { DUMMY_IDS, type PracticeCommand, type PracticeState } from './dummyProtocol';
import { UPDATE_INTERVAL_MS } from './protocol';

const BLEND_TIME = UPDATE_INTERVAL_MS / 1000;
const SNAP_DISTANCE_SQUARED = 100;

export class SharedPractice {
  private following = false;
  private initialized = false;
  private elapsed = BLEND_TIME;
  private readonly tracks = DUMMY_IDS.map(() => ({ origin: new Vector3(), target: new Vector3() }));
  private readonly position = new Vector3();

  constructor(
    private readonly dummies: [TrainingDummy, TrainingDummy, TrainingDummy],
    private readonly combat: CombatWorld,
    private readonly allyEnabled: () => boolean,
    private readonly setAllyEnabled: (enabled: boolean) => void,
  ) {}

  setFollowing(send: ((command: PracticeCommand) => void) | null): void {
    if (this.following && this.initialized && !send) {
      this.dummies.forEach((dummy, index) => dummy.follow(this.tracks[index]!.target));
    }
    this.following = send !== null;
    this.combat.relayEffect = send ? (target, effect) => {
      const id = DUMMY_IDS.find((dummy) => dummy === target);
      if (!id) return false;
      send({ type: 'effect', id, effect });
      return true;
    } : undefined;
    if (!send) this.initialized = false;
    this.dummies.forEach((dummy, index) => {
      dummy.onMotion = send ? (motion) => send({ type: 'dummy', id: DUMMY_IDS[index]!, motion }) : undefined;
    });
  }

  receive(state: PracticeState): void {
    this.setAllyEnabled(state.allyEnabled);
    this.dummies.forEach((dummy, index) => {
      const track = this.tracks[index]!;
      const snapshot = state.dummies[index]!;
      track.target.fromArray(snapshot.position);
      dummy.receive(snapshot, !this.initialized || dummy.position.distanceToSquared(track.target) > SNAP_DISTANCE_SQUARED);
      track.origin.copy(dummy.position);
    });
    this.initialized = true;
    this.elapsed = 0;
  }

  capture(): PracticeState {
    const [dummy, runner, ally] = this.dummies;
    return { dummies: [dummy.capture(), runner.capture(), ally.capture()], allyEnabled: this.allyEnabled() };
  }

  apply(command: PracticeCommand, source = 'player'): void {
    if (command.type === 'toggleAlly') this.setAllyEnabled(!this.allyEnabled());
    else if (command.type === 'reset') {
      const [dummy, runner, ally] = this.dummies;
      dummy.reset();
      runner.reset();
      if (this.allyEnabled()) ally.reset();
    } else if (command.type === 'effect') {
      const effect = command.effect;
      this.combat.applyRelayedEffect(command.id, source, {
        ...effect, duration: effect.kind === 'root' ? Math.max(effect.duration, BLEND_TIME + 0.03) : effect.duration,
      });
    } else {
      const dummy = this.dummies[DUMMY_IDS.indexOf(command.id)];
      if (dummy && this.combat.get(dummy.id)) dummy.applyMotion(command.motion);
    }
  }

  tick(dt: number): void {
    if (this.following) {
      if (!this.initialized) return;
      this.elapsed = Math.min(this.elapsed + dt, BLEND_TIME);
      this.dummies.forEach((dummy, index) => {
        const { origin, target } = this.tracks[index]!;
        dummy.follow(this.position.lerpVectors(origin, target, this.elapsed / BLEND_TIME));
      });
      return;
    }
    for (const dummy of this.dummies) {
      if (!this.combat.get(dummy.id)) continue;
      const effects = this.combat.effectsFor(dummy.id);
      dummy.tick(dt, effects.root > 0, effects.slow);
    }
  }
}
