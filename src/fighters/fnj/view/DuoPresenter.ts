// Places both bodies and hands them their events. The poses live in FView and JView.
import { Group, Vector3 } from 'three';
import { angleDelta, moveToward } from '../../../core/math';
import type { GameEvents } from '../../../core/events';
import type { MotorSnapshot } from '../../../movement/types';
import { yawFromDirection } from '../../../movement/states/common';
import type { Socket } from '../../../presentation/ProceduralRig';
import { SwordTrail } from '../../../presentation/SwordTrail';
import { animationSection, type AnimationTuning } from '../../../presentation/tuning';
import type { CharacterPresenter, PresenterContext } from '../../types';
import { findPair, PAIRS } from '../arsenal/pairs';
import { fanAt, laneYaw, REST, sideOf, SIZE, slot } from '../duo/formation';
import { BallView } from './BallView';
import { BatView } from './BatView';
import { Cracks } from './Cracks';
import { FView } from './FView';
import { JView } from './JView';
import { NightAura } from './NightAura';
import { WhipView } from './WhipView';

const _dir = new Vector3();
const _side = new Vector3();
const _destination = new Vector3();
const SELECT_SPACING = 0.49 * SIZE;
const BLADE_LENGTH = 1.47 * SIZE;
const FOLLOW_SHARPNESS = 40;
/** The slam's fist, against an ordinary punch's. */
const HAMMER_FIST = 1.9;
const BAT_FIST = 0.35;
/** F's swing as he slams or yanks someone: its length past the pull (s), and when it peaks. */
const PULL_TIME = 0.3;
const PULL_CONTACT = 0.4;
/** How far out and up he holds the bat (m). */
const BAT_ARM = 0.7 * SIZE;
const TURN_SHARPNESS = 26;
const FAN_TIME = 0.18;
/** Beyond this the partner was moved, not run (m). */
const SNAP_DISTANCE = 6;
/** Moving this much faster or slower than the leader, the partner looks where it runs (m/s). */
const SCAMPER = 2.5;

export class DuoPresenter implements CharacterPresenter {
  readonly root = new Group();
  private readonly f = new FView();
  private readonly j = new JView();
  private readonly trail = new SwordTrail();
  private readonly aura = new NightAura();
  private readonly cracks = new Cracks();
  private readonly whip = new WhipView();
  private readonly bat = new BatView();
  private readonly ball = new BallView();
  private grass = true;
  private readonly anim: AnimationTuning;
  private readonly unsubscribe: () => void;
  private jLeads = false;
  private readonly partnerFeet = new Vector3();
  private readonly lastFeet = new Vector3();
  private fan = 1;
  private initialized = false;

  constructor(ctx: PresenterContext) {
    this.anim = ctx.store.register(animationSection, { owner: ctx.def.id });
    this.root.add(this.f.rig.root, this.j.rig.root, this.trail.mesh, this.cracks.mesh, this.bat.mesh, this.ball.mesh, this.ball.armMesh, ...this.whip.meshes, this.aura.mesh);
    this.trail.setColor(PAIRS[0].spark);
    this.unsubscribe = ctx.events.on('ability:used', (e) => this.onAbility(e));
  }

  private onAbility(e: GameEvents['ability:used']): void {
    switch (e.ability) {
      case 'fnj.pair': {
        const pair = findPair(e.variant);
        if (!pair) return;
        this.f.blade.equip(pair.model);
        this.trail.setColor(pair.spark);
        this.aura.onBlade = pair.id === 'night';
        this.grass = pair.id === 'grass';
        this.whip.stop();
        return;
      }
      case 'fnj.windup':
        if (e.duration) (e.variant === 'slash' ? this.f : this.j).prepare(e.duration);
        return;
      case 'fnj.lead':
        this.setRemoteForm(e.variant ?? null);
        if (e.duration) (this.jLeads ? this.j : this.f).takeLead();
        else {
          this.initialized = false;
          this.stop();
        }
        return;
      case 'fnj.big':
        if (!e.duration || !e.charge || e.x == null || e.y == null || e.z == null) return;
        if (e.variant !== 'hammer') this.j.takeLead(); // the flash that says something big is coming
        if (e.variant === 'flail') {
          this.ball.wind(e.duration);
          return;
        }
        if (e.variant === 'bat') {
          // The bat does the reaching; his arm only points the way.
          this.bat.start(e.duration, e.charge, e.x, e.y, e.z);
          const { position } = this.j.rig.root;
          _dir.set(e.x - position.x, 0, e.z - position.z).normalize().multiplyScalar(BAT_ARM);
          this.j.start(e.duration, e.charge, position.x + _dir.x, position.y + BAT_ARM, position.z + _dir.z, true, BAT_FIST);
          return;
        }
        this.j.start(e.duration, e.charge, e.x, e.y, e.z, false, e.variant === 'hammer' ? HAMMER_FIST : 1);
        return;
      case 'fnj.orbit':
        this.ball.orbit(e.variant === 'on');
        return;
      case 'fnj.ball':
        if (e.duration && e.charge && e.x != null && e.y != null && e.z != null) this.ball.fling(e.duration, e.charge, e.x, e.y, e.z);
        return;
      case 'fnj.crack':
        if (e.x != null && e.y != null && e.z != null && e.radius) this.cracks.open(e.x, e.y, e.z, e.radius, e.variant === 'blood');
        return;
      case 'fnj.tip':
        if (e.x != null && e.y != null && e.z != null) this.whip.burst(e.x, e.y, e.z);
        return;
      case 'fnj.snare':
        if (e.x == null || e.y == null || e.z == null) this.whip.letGo();
        else {
          this.whip.hold(this.f.aim, e.x, e.y, e.z, e.duration ?? 0, e.radius ?? 0.4);
          // Another swing drags them down, or home.
          if (e.variant !== 'wrap') this.f.start((e.duration ?? 0) + PULL_TIME, PULL_CONTACT, e.x, e.y, e.z);
        }
        return;
      case 'fnj.haste':
        this.aura.haste(e.variant, e.duration ?? 0);
        return;
      case 'fnj.cancel':
        this.stop();
        return;
      case 'fnj.punch':
      case 'fnj.slash':
        if (!e.duration || !e.charge || e.charge >= 1 || e.x == null || e.y == null || e.z == null) return;
        (e.ability === 'fnj.punch' ? this.j : this.f).start(e.duration, e.charge, e.x, e.y, e.z, e.variant === 'free');
        if (this.grass && e.ability === 'fnj.slash') this.whip.start(e.duration, e.charge);
    }
  }

  private stop(): void {
    this.f.stop();
    this.j.stop();
    this.whip.stop();
    this.bat.stop();
    this.ball.stop();
  }

  setRemoteForm(form: string | null): void {
    const j = form === 'j';
    if (j === this.jLeads) return;
    // Nobody moves: the old leader is the partner from where they stand.
    this.partnerFeet.copy((this.jLeads ? this.j : this.f).rig.root.position);
    this.lastFeet.copy(this.partnerFeet);
    this.jLeads = j;
  }

  update(snap: MotorSnapshot, dt: number, selectionBlend = 0): void {
    const lead = this.jLeads ? this.j : this.f;
    const partner = this.jLeads ? this.f : this.j;
    const a = lead.rig.root, b = partner.rig.root;
    const side = sideOf(this.jLeads);
    const yaw = snap.facingYaw;
    const feet = this.partnerFeet;
    const target = snap.attachPoint ?? slot(snap.position, yaw, side, REST.spacing, REST.lane, _destination);
    const fresh = !this.initialized || feet.distanceTo(target) > SNAP_DISTANCE;
    if (fresh) feet.copy(target);
    else {
      // The slot moves in sim ticks. Carry the partner along with the leader between them.
      feet.addScaledVector(snap.velocity, dt).lerp(target, 1 - Math.exp(-FOLLOW_SHARPNESS * dt));
    }
    if (!snap.grounded) feet.y = snap.position.y;
    if (fresh) this.lastFeet.copy(feet);
    const speed = Math.hypot(snap.velocity.x, snap.velocity.z);
    _dir.subVectors(feet, this.lastFeet).setY(0);
    const stride = dt > 0 ? _dir.length() / dt : 0;
    this.lastFeet.copy(feet);
    const attacking = this.f.attacking || this.j.attacking;
    this.fan = moveToward(this.fan, attacking ? 1 : fanAt(speed), dt / FAN_TIME);
    let leadYaw = yaw;
    let partnerYaw = laneYaw(yaw, side, REST.lane, this.fan);
    // Scampering round after a turn, it looks where it runs.
    if (snap.grounded && !attacking && stride > SCAMPER && Math.abs(stride - speed) > SCAMPER) {
      partnerYaw = yawFromDirection(_dir.x, _dir.z);
    }
    const turn = fresh ? 1 : 1 - Math.exp(-TURN_SHARPNESS * dt);
    leadYaw = this.bodyYaw(lead, leadYaw, turn);
    partnerYaw = this.bodyYaw(partner, partnerYaw, turn);
    this.initialized = true;
    a.position.copy(snap.position);
    b.position.copy(feet);

    if (selectionBlend > 0) {
      // Move the roots equally around the camera pivot.
      _side.set(Math.cos(yaw), 0, -Math.sin(yaw));
      a.position.lerp(_destination.copy(snap.position).addScaledVector(_side, -side * SELECT_SPACING), selectionBlend);
      b.position.lerp(_destination.copy(snap.position).addScaledVector(_side, side * SELECT_SPACING), selectionBlend);
      leadYaw += selectionBlend * angleDelta(leadYaw, yaw);
      partnerYaw += selectionBlend * angleDelta(partnerYaw, yaw);
    }
    lead.update(snap, dt, this.anim, leadYaw, speed);
    partner.update(snap, dt, this.anim, partnerYaw, stride);
    this.trail.update(dt, this.f.sweeping, this.f.blade, BLADE_LENGTH);
    this.aura.update(dt, this.f.rig.root, this.f.blade);
    this.cracks.update(dt);
    this.whip.update(dt, this.f.blade, this.f.aim);
    this.ball.update(dt, this.j.rig.root.position, this.j.rig.socket('handR', _side));
    this.j.ball = this.ball.shown ? this.ball.position : null;
    this.bat.update(dt, this.j.rig.socket('handR', _side));
  }

  /** Each body turns on its own, so a swap never spins one of them. */
  private bodyYaw(body: FView | JView, wanted: number, share: number): number {
    body.yaw += angleDelta(body.yaw, wanted) * share;
    return body.yaw;
  }

  getSocket(name: Socket, out: Vector3): Vector3 {
    return (this.jLeads ? this.j : this.f).rig.socket(name, out);
  }

  dispose(): void {
    this.unsubscribe();
    this.trail.dispose();
    this.aura.dispose();
    this.cracks.dispose();
    this.whip.dispose();
    this.bat.dispose();
    this.ball.dispose();
    this.f.dispose();
    this.j.dispose();
    this.root.removeFromParent();
  }
}
