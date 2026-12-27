// Swaps the pair for the Suit and back: the dive, the big body, its dust, and the pop.
import { Group, type Vector3 } from 'three';
import type { GameEvents } from '../../../core/events';
import type { MotorSnapshot } from '../../../movement/types';
import type { AnimationTuning } from '../../../presentation/tuning';
import type { FView } from '../view/FView';
import type { JView } from '../view/JView';
import { Entrance } from './Entrance';
import { Puffs } from './Puffs';
import { SuitView } from './SuitView';

const TURN_SHARPNESS = 18;

export class SuitShow {
  readonly root = new Group();
  readonly body = new SuitView();
  private readonly entrance: Entrance;
  private readonly dust = new Puffs(0xcdb893, 0.7, 7, 0.45, 0.5);
  private readonly scraps = new Puffs(0xffc02a, 1, 44, 0.6, 1);
  private stage: 'off' | 'entering' | 'on' = 'off';
  /** It has just burst: the two are back where it stood. */
  popped = false;

  constructor(private readonly f: FView, private readonly j: JView) {
    this.entrance = new Entrance(f, j);
    this.root.add(this.body.rig.root, this.dust.mesh, this.scraps.mesh);
    this.body.rig.root.visible = false;
  }

  /** The pair's own drawing stands aside. */
  get active(): boolean { return this.stage !== 'off'; }
  get worn(): boolean { return this.stage === 'on'; }

  onEvent({ ability, variant, duration, charge, x, y, z }: GameEvents['ability:used']): void {
    if (x == null || y == null || z == null) return;
    if (ability === 'fnj.step') {
      this.body.footfall(charge ?? 0);
      this.dust.burst(x, y, z, 0.7 + 0.9 * (charge ?? 0));
      return;
    }
    if (variant === 'enter') {
      this.stage = 'entering';
      this.entrance.start(duration ?? 1);
    } else if (variant === 'grow') {
      this.wear(true);
      this.body.flex(duration ?? 0);
      this.dust.burst(x, y, z, 2.6);
    } else {
      if (variant === 'pop') {
        this.scraps.burst(x, y + 1.4, z, 3.4);
        this.popped = true;
      }
      this.wear(false);
    }
  }

  /** At once, with no show. */
  wear(on: boolean): void {
    if (on === this.worn && this.stage !== 'entering') return;
    this.entrance.end();
    this.stage = on ? 'on' : 'off';
    this.body.stop();
    this.body.rig.root.visible = on;
    this.f.rig.root.visible = this.j.rig.root.visible = !on;
    this.fresh = on;
  }
  private fresh = false;

  update(snap: MotorSnapshot, dt: number, anim: AnimationTuning, slot: Readonly<Vector3>): void {
    this.dust.update(dt);
    this.scraps.update(dt);
    if (this.stage === 'entering') this.entrance.update(snap, dt, slot);
    if (this.stage !== 'on') return;
    const { body } = this;
    body.yaw = this.fresh ? snap.facingYaw
      : body.yaw + Math.atan2(Math.sin(snap.facingYaw - body.yaw), Math.cos(snap.facingYaw - body.yaw)) * (1 - Math.exp(-TURN_SHARPNESS * dt));
    this.fresh = false;
    body.rig.root.position.copy(snap.position);
    body.update(snap, dt, anim, body.yaw, Math.hypot(snap.velocity.x, snap.velocity.z));
  }

  dispose(): void {
    this.entrance.dispose();
    this.dust.dispose();
    this.scraps.dispose();
    this.body.dispose();
  }
}
