// Places both bodies and hands them their events. The poses live in FView and JView.
import { Group, Vector3 } from 'three';
import { angleDelta, moveToward } from '../../../core/math';
import type { GameEvents } from '../../../core/events';
import { createSnapshot } from '../../../movement/snapshot';
import type { MotorSnapshot } from '../../../movement/types';
import { yawFromDirection } from '../../../movement/states/common';
import type { Socket } from '../../../presentation/ProceduralRig';
import { SwordTrail } from '../../../presentation/SwordTrail';
import { animationSection, type AnimationTuning } from '../../../presentation/tuning';
import type { CharacterPresenter, PresenterContext } from '../../types';
import { findPair, PAIRS } from '../arsenal/pairs';
import { fanAt, laneYaw, REST, sideOf, SIZE, slot } from '../duo/formation';
import { BlueShow } from '../blue/BlueShow';
import { LaunchShow } from '../launch/LaunchShow';
import { SuitShow } from '../suit/SuitShow';
import { BallView } from './BallView';
import { BatView } from './BatView';
import { Cracks } from './Cracks';
import { FView } from './FView';
import { gaitSection } from './gait';
import { HandLift } from './HandLift';
import { HeroShow } from './HeroShow';
import { JView } from './JView';
import { LivingBlade } from './LivingBlade';
import { NightAura } from './NightAura';
import { SwapCue } from './SwapCue';

const _dir = new Vector3();
const _side = new Vector3();
const _destination = new Vector3();
const _ride = new Vector3();
const SELECT_SPACING = 0.49 * SIZE;
const BLADE_LENGTH = 1.47 * SIZE;
const FOLLOW_SHARPNESS = 40;
/** At the launch's speed, ticks show: the partner keeps up mostly by the leader's own speed. */
const FLY_SHARPNESS = 14;
/** F's swing as he slams or yanks someone: its length past the pull (s), and when it peaks. */
const PULL_TIME = 0.3;
const PULL_CONTACT = 0.4;
const TURN_SHARPNESS = 26;
const FAN_TIME = 0.18;
/** Turning in for the Aww Yeah punch (s). */
const LEVEL_TIME = 0.05;
/** Beyond this the partner was moved, not run (m). */
const SNAP_DISTANCE = 6;
/** Moving this much faster or slower than the leader, the partner looks where it runs (m/s). */
const SCAMPER = 2.5;

/** How long they stay on guard after a strike (s). */
const ON_GUARD = 0.6;

const ahead = ({ yaw, rig: { root: { position: p } } }: JView): [number, number, number] =>
  [p.x - 3 * Math.sin(yaw), p.y + SIZE, p.z - 3 * Math.cos(yaw)];

export class DuoPresenter implements CharacterPresenter {
  readonly root = new Group();
  private readonly f = new FView();
  private readonly j = new JView();
  private readonly trail = new SwordTrail();
  private readonly aura = new NightAura();
  private readonly cracks = new Cracks();
  private readonly whip = new LivingBlade();
  private readonly cue = new SwapCue();
  private readonly bat = new BatView();
  private readonly ball = new BallView();
  private readonly hero = new HeroShow(this.f, this.j);
  private readonly lift = new HandLift(this.f, this.j);
  private readonly suit = new SuitShow(this.f, this.j);
  private readonly launch = new LaunchShow(this.f, this.j, this.hero.comic);
  private readonly blue = new BlueShow(this.j, this.hero.comic);
  /** What F is doing while J is away: standing there. */
  private readonly still: MotorSnapshot = { ...createSnapshot(), grounded: true };
  /** What they fight with: put away in the Suit. */
  private readonly gear = new Group();
  /** The night sword is out, or on its way. */
  private night = false;
  private readonly anim: AnimationTuning;
  private readonly unsubscribe: () => void;
  private jLeads = false;
  private readonly partnerFeet = new Vector3();
  private readonly lastFeet = new Vector3();
  /** Left of their guard: it lasts through the pause after a big attack (s). */
  private fighting = 0;
  private fan = 1;
  private initialized = false;

  constructor(ctx: PresenterContext) {
    this.anim = ctx.store.register(animationSection, { owner: ctx.def.id });
    this.f.jolly = this.j.jolly = ctx.store.register(gaitSection, { owner: ctx.def.id });
    this.root.add(this.launch.root, this.blue.root, this.f.rig.root, this.j.rig.root, this.cracks.mesh, this.suit.root, this.hero.comic.root, this.gear);
    this.gear.add(this.trail.mesh, this.bat.mesh, this.bat.trail.mesh, this.ball.mesh, this.ball.armMesh, ...this.whip.meshes, ...this.hero.arm.meshes, this.cue.mesh, this.aura.mesh);
    this.trail.setColor(PAIRS[0].spark);
    this.launch.color = PAIRS[0].spark;
    const off = [
      ctx.events.on('ability:used', (e) => this.onAbility(e)),
      ctx.events.on('movement:airJumped', () => this.lift.start()),
    ];
    this.unsubscribe = () => { for (const stop of off) stop(); };
  }

  private onAbility(e: GameEvents['ability:used']): void {
    switch (e.ability) {
      case 'fnj.pair': {
        const pair = findPair(e.variant);
        if (!pair) return;
        this.f.take(pair.model);
        this.trail.setColor(pair.spark);
        this.launch.color = pair.spark;
        this.night = pair.id === 'night';
        this.whip.stop();
        this.cue.stop();
        return;
      }
      case 'fnj.windup':
        if (e.duration) (e.variant === 'slash' ? this.f : this.j).prepare(e.duration, e.variant === 'slash' ? 'cleave' : undefined);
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
        if (e.variant === 'spin') {
          this.ball.spin(e.duration ?? 0);
          return;
        }
        if (e.variant === 'twirl') {
          this.bat.hold();
          this.j.prepare(Math.max(0.05, e.duration ?? 0), 'bat');
          return;
        }
        if (!e.duration || !e.charge || e.x == null || e.y == null || e.z == null) return;
        if (e.variant !== 'hammer' && e.variant !== 'swing') this.j.takeLead(); // the flash that says something big is coming
        if (e.variant === 'flail') {
          this.ball.wind(e.duration);
          this.j.start(e.duration * 1.1, 1 / 1.1, ...ahead(this.j), 'wind-free');
          return;
        }
        const swings = e.variant === 'bat' || e.variant === 'swing';
        if (swings) this.bat.start(e.duration, e.charge, e.x, e.y, e.z);
        this.j.start(e.duration, e.charge, e.x, e.y, e.z, swings ? 'bat' : e.variant);
        return;
      case 'fnj.orbit':
        this.ball.orbit(e.variant === 'on');
        return;
      case 'fnj.ball':
        if (!e.duration || !e.charge || e.x == null || e.y == null || e.z == null) return;
        this.ball.fling(e.duration, e.charge, e.x, e.y, e.z);
        this.j.start(e.duration, e.charge, e.x, e.y, e.z, 'throw');
        return;
      case 'fnj.blue':
      case 'fnj.arms':
      case 'fnj.wild':
        if (e.variant === 'enter') this.stop();
        this.blue.onEvent(e);
        return;
      case 'fnj.launch':
        this.launch.onEvent(e);
        return;
      case 'fnj.suit':
      case 'fnj.step':
      case 'fnj.suitPunch':
      case 'fnj.clap':
      case 'fnj.elbow':
      case 'fnj.smash':
        if (e.variant === 'enter') this.stop();
        this.suit.onEvent(e);
        return;
      case 'fnj.hero':
        if (e.duration && e.charge && e.x != null && e.y != null && e.z != null) this.hero.start(e.duration, e.charge, e.hold ?? 0, e.x, e.y, e.z);
        return;
      case 'fnj.heroHit':
        this.hero.land();
        return;
      case 'fnj.watch':
        if (e.duration && e.x != null && e.y != null && e.z != null && !this.j.attacking) this.j.start(e.duration, 0.5, e.x, e.y, e.z, 'watch');
        return;
      case 'fnj.cue': {
        const next = PAIRS[(PAIRS.findIndex((p) => p.id === e.variant) + 1) % PAIRS.length]!;
        this.cue.start(next.spark, e.duration ?? 0);
        this.f.takeLead(next.spark);
        return;
      }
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
          if (e.variant !== 'wrap') this.f.start((e.duration ?? 0) + PULL_TIME, PULL_CONTACT, e.x, e.y, e.z, 'pull');
        }
        return;
      case 'fnj.haste':
        this.aura.haste(e.variant, e.duration ?? 0);
        if (e.variant === 'cast') this.f.raise((e.duration ?? 0) + PULL_TIME);
        return;
      case 'fnj.cancel':
        this.stop();
        return;
      case 'fnj.punch':
      case 'fnj.slash':
        if (!e.duration || !e.charge || e.charge >= 1 || e.x == null || e.y == null || e.z == null) return;
        (e.ability === 'fnj.punch' ? this.j : this.f).start(e.duration, e.charge, e.x, e.y, e.z, e.variant);
    }
  }

  private stop(): void {
    this.lift.stop();
    this.launch.stop();
    this.blue.stop();
    this.hero.stop();
    this.f.stop();
    this.j.stop();
    this.whip.stop();
    this.cue.stop();
    this.bat.stop();
    this.ball.stop();
  }

  setRemoteForm(form: string | null): void {
    this.suit.wear(form === 'suit');
    const j = form === 'j';
    if (j === this.jLeads) return;
    // Nobody moves: the old leader is the partner from where they stand.
    this.partnerFeet.copy((this.jLeads ? this.j : this.f).feet);
    this.lastFeet.copy(this.partnerFeet);
    this.jLeads = j;
  }

  update(snap: MotorSnapshot, dt: number, selectionBlend = 0): void {
    this.cracks.update(dt);
    this.suit.update(snap, dt, this.anim, this.partnerFeet);
    this.hero.comic.update(dt);
    this.gear.visible = !this.suit.active;
    if (this.suit.active) return;
    if (this.suit.popped) {
      // Both burst out of the middle.
      this.suit.popped = false;
      this.partnerFeet.copy(snap.position);
      this.lastFeet.copy(snap.position);
      this.f.tumble();
    }
    const lead = this.jLeads ? this.j : this.f;
    const partner = this.jLeads ? this.f : this.j;
    const a = lead.rig.root, b = partner.rig.root;
    const side = sideOf(this.jLeads);
    const yaw = snap.facingYaw;
    const feet = this.partnerFeet;
    const target = snap.attachPoint ?? slot(snap.position, yaw, side, REST.spacing, REST.lane, _destination);
    const { blue, launch } = this;
    // Riding something: where it stands is measured from the leader, who is drawn between ticks.
    const ridden = snap.carried.lengthSq() > 1 && !launch.active && !blue.active;
    if (ridden) {
      _ride.copy(target).sub(snap.lag);
      feet.addScaledVector(snap.carried, dt);
      this.lastFeet.addScaledVector(snap.carried, dt);
    }
    const fresh = !this.initialized || feet.distanceTo(target) > SNAP_DISTANCE;
    if (fresh) feet.copy(ridden ? _ride : target);
    else {
      // The slot moves in sim ticks. Carry the partner along with the leader between them.
      if (launch.moving && !blue.active) feet.addScaledVector(snap.velocity, dt);
      feet.lerp(ridden ? _ride : target, 1 - Math.exp(-(launch.flying ? FLY_SHARPNESS : launch.settling || FOLLOW_SHARPNESS) * dt));
    }
    if (!snap.grounded && !launch.active && !blue.active) feet.y = snap.position.y;
    if (fresh) this.lastFeet.copy(feet);
    const speed = Math.hypot(snap.velocity.x, snap.velocity.z);
    _dir.subVectors(feet, this.lastFeet).setY(0);
    const stride = dt > 0 ? _dir.length() / dt : 0;
    this.lastFeet.copy(feet);
    this.fighting = this.f.attacking || this.j.attacking ? ON_GUARD : Math.max(0, this.fighting - dt);
    const attacking = this.fighting > 0;
    const level = this.hero.level;
    this.fan = moveToward(this.fan, level ? 0 : attacking ? 1 : fanAt(speed), dt / (level ? LEVEL_TIME : FAN_TIME));
    let leadYaw = yaw;
    let partnerYaw = laneYaw(yaw, side, REST.lane, this.fan);
    // Scampering round after a turn, it looks where it runs.
    if (snap.grounded && !attacking && stride > SCAMPER && Math.abs(stride - speed) > SCAMPER) {
      partnerYaw = yawFromDirection(_dir.x, _dir.z);
    }
    launch.yaw = yaw;
    launch.update(dt, this.jLeads ? feet : snap.position, this.jLeads ? snap.position : feet, snap.velocity);
    if (launch.active) {
      leadYaw = partnerYaw = yaw;
      // F points straight out from J's rear, so J faces the other way.
      if (launch.loaded) leadYaw = (partnerYaw = yawFromDirection(this.f.way.x, this.f.way.z)) + Math.PI;
    }
    if (blue.active) partnerYaw = this.f.yaw;
    const turn = fresh || launch.swinging ? 1 : 1 - Math.exp(-TURN_SHARPNESS * dt);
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
    this.f.grip = this.whip.grip;
    this.lift.advance(dt);
    this.bat.update(dt, this.j.feet, this.j.yaw);
    this.j.bat = this.bat.mesh.visible ? this.bat.way : null;
    lead.update(snap, dt, this.anim, leadYaw, speed);
    partner.update(blue.active ? this.still : snap, dt, this.anim, partnerYaw, stride);
    launch.finish(dt);
    if (!launch.active && !blue.active) this.lift.update();
    blue.update(snap, dt);
    if (blue.active) this.j.rig.root.visible = false;
    this.whip.update(dt, this.f, this.f.grass && !this.f.posing && !launch.stiff);
    this.hero.update(dt);
    this.f.blade.bare(this.whip.out);
    this.cue.update(dt, this.f.feet);
    this.trail.update(dt, this.f.sweeping && !this.whip.out && !this.f.posing, this.f.blade, BLADE_LENGTH);
    this.aura.onBlade = this.night && !this.f.drawing;
    this.aura.update(dt, this.f.rig.root, this.f.blade);
    this.ball.update(dt, this.j.rig.root.position, this.j.rig.socket('handR', _side));
    this.j.held = this.ball.shown ? this.ball.position : null;
    this.bat.place(dt, this.j.rig.socket('handR', _side));
  }

  /** Each body turns on its own, so a swap never spins one of them. */
  private bodyYaw(body: FView | JView, wanted: number, share: number): number {
    body.yaw += angleDelta(body.yaw, wanted) * share;
    return body.yaw;
  }

  getSocket(name: Socket, out: Vector3): Vector3 {
    return (this.suit.worn ? this.suit.body : this.jLeads ? this.j : this.f).rig.socket(name, out);
  }

  dispose(): void {
    this.unsubscribe();
    this.trail.dispose();
    this.aura.dispose();
    this.cracks.dispose();
    this.whip.dispose();
    this.hero.dispose();
    this.suit.dispose();
    this.launch.dispose();
    this.blue.dispose();
    this.cue.dispose();
    this.bat.dispose();
    this.ball.dispose();
    this.f.dispose();
    this.j.dispose();
    this.root.removeFromParent();
  }
}
