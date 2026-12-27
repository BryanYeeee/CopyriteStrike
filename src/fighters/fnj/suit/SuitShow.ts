// Swaps the pair for the Suit and back: the dive, the big body, its dust, and the pop.
import { Group, type Vector3 } from 'three';
import type { GameEvents } from '../../../core/events';
import type { MotorSnapshot } from '../../../movement/types';
import type { AnimationTuning } from '../../../presentation/tuning';
import type { FView } from '../view/FView';
import type { JView } from '../view/JView';
import { Entrance } from './Entrance';
import { Puffs } from './Puffs';
import { SuitFx } from './SuitFx';
import { SuitView } from './SuitView';

const TURN_SHARPNESS = 18;

export class SuitShow {
  readonly root = new Group();
  readonly body = new SuitView();
  private readonly entrance: Entrance;
  private readonly dust = new Puffs(0xcdb893, 0.7, 7, 0.45, 0.5);
  private readonly scraps = new Puffs(0xffc02a, 1, 44, 0.6, 1);
  private readonly fx = new SuitFx();
  /** How long he has been charging a clap, of how long; -1 when he isn't (s). */
  private charging = -1;
  private chargeTime = 1;
  private stage: 'off' | 'entering' | 'on' = 'off';
  /** It has just burst: the two are back where it stood. */
  popped = false;

  constructor(private readonly f: FView, private readonly j: JView) {
    this.entrance = new Entrance(f, j);
    this.root.add(this.body.rig.root, this.dust.mesh, this.scraps.mesh, this.fx.root);
    this.body.rig.root.visible = false;
  }

  /** The pair's own drawing stands aside. */
  get active(): boolean { return this.stage !== 'off'; }
  get worn(): boolean { return this.stage === 'on'; }

  onEvent(e: GameEvents['ability:used']): void {
    const { ability, variant, duration, charge, x, y, z, radius } = e;
    if (ability === 'fnj.clap' && variant !== 'clap') {
      this.charging = variant === 'charge' ? 0 : -1;
      this.chargeTime = duration || 1;
      if (variant === 'charge') this.body.prepare(0.22, 'clap');
      else this.body.stop();
      return;
    }
    if (x == null || y == null || z == null) return;
    if (ability === 'fnj.step') {
      this.body.footfall(charge ?? 0);
      this.dust.burst(x, y, z, 0.7 + 0.9 * (charge ?? 0));
      return;
    }
    if (ability === 'fnj.suitPunch') {
      if (duration && charge) this.body.start(duration, charge, x, y, z, variant);
      return;
    }
    if (ability === 'fnj.clap') {
      this.charging = -1;
      const { position, rotation } = this.body.rig.root;
      // Off the ground it throws him back, and it takes him longer to gather himself.
      const loose = this.body.airborne;
      this.body.start((duration ?? 0.3) + (loose ? 0.35 : 0.1), loose ? 0.09 : 0.14, position.x - 4 * Math.sin(rotation.y), y, position.z - 4 * Math.cos(rotation.y), 'clap');
      this.body.muscles.kick(16);
      for (const share of [1, 0.72, 0.45]) this.fx.burst(x, y + 0.5 * (share - 0.7), z, (radius ?? 5) * share);
      this.dust.burst(x, y - 1.5, z, 0.5 * (radius ?? 5));
      return;
    }
    if (ability === 'fnj.elbow' || ability === 'fnj.smash') {
      const elbow = ability === 'fnj.elbow', reach = radius ?? 5;
      this.body.muscles.kick(elbow ? 24 : 14);
      this.fx.burst(x, y + 0.15, z, reach * 1.15);
      if (elbow) {
        // The whole of him lands: rings stacked up, and dust to the edge.
        this.fx.burst(x, y + 0.7, z, reach * 0.8);
        this.fx.burst(x, y + 1.3, z, reach * 0.5);
        this.dust.burst(x, y, z, reach * 0.5);
      }
      this.dust.burst(x, y, z, reach);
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
    this.charging = -1;
    this.body.stop();
    this.body.rig.root.visible = on;
    this.f.rig.root.visible = this.j.rig.root.visible = !on;
    this.fresh = on;
  }
  private fresh = false;

  update(snap: MotorSnapshot, dt: number, anim: AnimationTuning, slot: Readonly<Vector3>): void {
    this.dust.update(dt);
    this.scraps.update(dt);
    if (this.charging >= 0) this.charging += dt;
    const suck = this.charging < 0 ? 0 : 0.25 + 0.75 * Math.min(1, this.charging / this.chargeTime);
    const { x, y, z } = snap.position;
    this.fx.update(dt, this.worn ? snap.attachPoint : null, suck, x, y + 1.6, z);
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
    this.fx.dispose();
    this.body.dispose();
  }
}
