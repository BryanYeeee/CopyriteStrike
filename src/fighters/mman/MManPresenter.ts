// Thin dispatcher: picks a pose, floats the figure and drives its extras. Presentation only.
import { MathUtils, Quaternion, Vector3 } from 'three';
import { angleDelta } from '../../core/math';
import { ActionLayer } from '../../presentation/ActionLayer';
import type { MotorSnapshot } from '../../movement/types';
import { blendPose, clearPose, createPose } from '../../presentation/pose';
import { MODEL_HEIGHT, type FloorContact, type Socket } from '../../presentation/ProceduralRig';
import { animationSection, type AnimationTuning } from '../../presentation/tuning';
import type { CharacterPresenter, PresenterContext } from '../types';
import {
  BIG_ACTION, FLYING_BIG_ACTION, FLYING_PUNCH_ACTIONS, PUNCH_ACTIONS, RELEASE_ACTION, THROW_ACTION,
} from './actions';
import { Cape, capeSection, type CapeTuning } from './cape';
import { dodgePose } from './dodge/poses';
import { EyeGlow, faceSection, Sparkle, type FaceTuning } from './face';
import { floatSection, FloatMotion, type FloatTuning } from './floatMotion';
import { FLIGHT } from './flight';
import { flightLookSection, flightPose, type FlightLookTuning } from './flightPose';
import { createMManRig } from './look';
import { heroPose, movementPose } from './poses';
import { PUNCH } from './punch/PunchAbility';
import { extension, STROKES } from './punch/strokes';
import { AirRings, airRingsSection, type AirRingsTuning } from './vfx/AirRings';
import { Ghosts } from './vfx/Ghosts';
import { AirStreams, streamsSection, type StreamsTuning } from './vfx/AirStreams';
import { zoomPose, type FlyPunch } from './zoom/poses';
import { ZOOM } from './zoom/ZoomState';
import { FLANK } from './zoom/FlankState';
import { CARRY } from './zoom/Carry';
import { CHARGED } from './zoom/Charged';
import { FistGlow } from './vfx/FistGlow';
import { Shockwave } from './vfx/Shockwave';
import { MeteorFx } from './vfx/MeteorFx';
import { Notes } from './vfx/Notes';
import { GuitarView } from './music/GuitarView';
import { MUSIC } from './music/MusicAbility';
import { playPose } from './music/playPose';
import { specialPose } from './specialPoses';
import { METEOR } from './meteor/MeteorState';
import { SKY_BREAKER } from './skyBreaker/SkyBreakerState';
import { LaserBeam } from './vfx/LaserBeam';
import { LASER } from './laser/LaserAbility';
import { GRILL } from './zoom/Grill';

// The raised emblem and folded cape both extend beyond the shared rig's roll contacts.
const contacts: FloorContact[] = [
  ['head', 0.32, 0.04, -0.12], ['head', 0.24, 0.04, 0.11],
  ['chest', 0.22, 0.07, -0.19], ['chest', 0.07, 0.065, -0.21], ['hips', 0, 0.14],
  ['scarf1', 0, 0.03], ['scarf2', 0, 0.03], ['scarf3', 0, 0.03], ['scarf3', -0.36, 0.03],
  ['handL', -0.04, 0.07], ['handR', -0.04, 0.07], ['shinL', 0, 0.09], ['shinR', 0, 0.09],
  ['footL', 0, 0.055], ['footR', 0, 0.055], ['footL', 0, 0.055, -0.18], ['footR', 0, 0.055, -0.18],
];
const STREAM_JOINTS = ['handL', 'handR', 'footL', 'footR', 'upperArmL', 'upperArmR'] as const;
/** How much of the turn rate a flying turn banks by. */
const BANK_PER_TURN = 0.25;
const ROLL_AXIS = new Vector3(0, 0, 1);
/** The dodges that move fast enough to tear the air. */
const SPEEDY = /^mman\.dodge\.(left|right|back|slipLeft|slipRight)(\.fly)?$/;
const BANKING = /^mman\.zoom(\.(accel|burst|carry|laser))?$/;
/** His eyes burn through laser eyes and heat vision. */
const LASING = /^mman\.(laser|zoom\.(laser|grill))/;
/** Rolls are quick, so the joints take their shape faster. */
const DODGE_SHARPNESS = 2;
const STRIKE_SHARPNESS = 2.5;
const RETURN_SHARPNESS = 1.1;
/** How much bigger the fist gets at full reach. */
const SMEAR = 0.13;
const _normal = new Vector3();
const _drift = new Vector3();
const _centre = new Vector3();
const _bank = new Quaternion();

export function createMManPortrait(height: number) {
  const rig = createMManRig(height);
  const pose = createPose();
  heroPose(pose, 0);
  rig.apply(pose, 1, 1);
  return rig;
}

export class MManPresenter implements CharacterPresenter {
  private readonly rig;
  private readonly anim: AnimationTuning;
  private readonly float: FloatTuning;
  private readonly face: FaceTuning;
  private readonly capeTuning: CapeTuning;
  private readonly look: FlightLookTuning;
  private readonly streamTuning: StreamsTuning;
  private readonly ringTuning: AirRingsTuning;
  private readonly rings = new AirRings();
  private readonly ghosts = new Ghosts();
  private ringWait = 0;
  private readonly glow = new FistGlow();
  private readonly shock = new Shockwave();
  private readonly meteor = new MeteorFx();
  private readonly notes = new Notes();
  private readonly guitar = new GuitarView();
  private playing = false;
  private beats = 0;
  private beatLength = 0.45;
  private readonly beam = new LaserBeam();
  private lastPose = '';
  private readonly pose = createPose();
  private readonly flying = createPose();
  private readonly motion = new FloatMotion();
  private readonly cape = new Cape();
  private readonly actions = new ActionLayer();
  private readonly unsubscribe: () => void;
  /** Seconds the running action stays frozen on contact. */
  private freeze = 0;
  private readonly punch = { index: -1, time: 0, length: 0 };
  private readonly flyPunch: FlyPunch = { hand: 'L', progress: 0 };
  private flyTime = Infinity;
  private flyLength = 0.3;
  private readonly sparkle = new Sparkle();
  private readonly eyes = new EyeGlow();
  private readonly streams = new AirStreams();
  private readonly sources = STREAM_JOINTS.map(() => new Vector3());
  private time = 0;
  private flightTime = 0;
  private flightWeight = 0;
  private bank = 0;
  private yaw: number | null = null;

  constructor(private readonly ctx: PresenterContext) {
    this.rig = createMManPortrait(ctx.def.body.standingHeight);
    this.rig.mount('head', this.sparkle.object);
    this.rig.mount('head', this.eyes.object);
    this.rig.mount('hips', this.guitar.object);
    this.rig.root.add(this.streams.mesh);
    const owner = ctx.def.id;
    this.anim = ctx.store.register(animationSection, { owner });
    this.float = ctx.store.register(floatSection, { owner });
    this.face = ctx.store.register(faceSection, { owner });
    this.capeTuning = ctx.store.register(capeSection, { owner });
    this.look = ctx.store.register(flightLookSection, { owner });
    this.streamTuning = ctx.store.register(streamsSection, { owner });
    this.ringTuning = ctx.store.register(airRingsSection, { owner });
    this.unsubscribe = ctx.events.on('ability:used', (move) => {
      if (move.ability === ZOOM && move.variant === 'punch') {
        this.flyPunch.hand = move.hand ?? 'L';
        this.flyTime = 0;
        this.flyLength = move.duration ?? 0.3;
        this.cape.whip(move.hand === 'L' ? -1 : 1);
      }
      if (move.ability === FLANK) {
        if (move.variant === 'arrive') this.sparkle.pop();
        if (move.variant === 'smash') this.bigPunch(move.duration ?? 0.42);
        if (move.variant === 'hit') this.impact(move, 2);
        return;
      }
      if (move.ability === MUSIC) {
        if (move.variant === 'on') {
          this.playing = true;
          this.beats = 0;
          this.beatLength = move.duration ?? 0.45;
        } else if (move.variant === 'off') this.playing = false;
        else if (move.variant === 'daze') {
          this.notes.daze(move.x ?? 0, move.y ?? 0, move.z ?? 0, move.duration ?? 0.7);
        }
        if (move.variant === 'beat') {
          this.cape.bounce();
          this.notes.burst(move.x ?? 0, move.y ?? 0, move.z ?? 0, move.radius ?? 5, move.charge ?? 12);
        }
        return;
      }
      if (move.ability === METEOR) {
        this.meteor.impact(move.x ?? 0, move.y ?? 0, move.z ?? 0, move.radius ?? 4);
        return;
      }
      if (move.ability === SKY_BREAKER) {
        _centre.set(move.x ?? 0, move.y ?? 0, move.z ?? 0);
        _normal.set(0, 1, 0);
        const radius = move.radius ?? 4;
        // A small pop on the press, the real burst when he strikes.
        if (move.variant === 'burst') this.shock.burst(_centre.x, _centre.y, _centre.z, radius);
        this.rings.burst(_centre, _normal, _drift.set(0, 0, 0), 3, radius * 0.6);
        return;
      }
      if (move.ability === GRILL) {
        this.sparkle.pop();
        this.actions.play(RELEASE_ACTION, 0.4);
        return;
      }
      if (move.ability === LASER) {
        if (move.variant === 'off') this.beam.off();
        else this.beam.report(move.x ?? 0, move.y ?? 0, move.z ?? 0);
        return;
      }
      if (move.ability === CHARGED) {
        // The wind-up itself is the zoom's pose. A perfect one lands biggest of all, in red.
        if (move.variant === 'hit' || move.variant === 'perfect') {
          if (move.variant === 'perfect') this.impact(move, 3, 0xff2a1f);
          else this.impact(move, Math.min(3, (move.duration ?? 0) / 0.05));
          this.sparkle.pop();
        }
        return;
      }
      if (move.ability === CARRY) {
        if (move.variant === 'launch') this.bigPunch(move.duration ?? 0.46);
        if (move.variant === 'throw') this.actions.play(THROW_ACTION, move.duration ?? 0.4);
        if (move.variant === 'hit') this.impact(move, 2);
        return;
      }
      if (move.ability !== PUNCH) return;
      if (move.variant === 'stop') {
        this.actions.stop();
        this.punch.index = -1;
      }
      else if (move.variant === 'hit') this.impact(move, 1);
      else this.play(Number(move.variant?.slice(1)), move.hand ?? 'L', move.duration ?? 0.3);
    });
  }

  get root() { return this.rig.root; }

  update(snap: MotorSnapshot, dt: number): void {
    const { pose, rig, motion, anim } = this;
    rig.root.position.copy(snap.position);
    rig.root.rotation.y = snap.facingYaw;
    this.time += dt;
    motion.update(snap, dt, this.float, anim.poseSharpness);
    clearPose(pose);
    movementPose(pose, snap, this.time, motion.side, motion.ahead);
    pose.pitch *= 1 - Math.min(1, Math.abs(motion.side));
    this.fly(snap, dt);
    const moment = dodgePose(pose, rig.spin, snap);
    this.actions.apply(pose, rig.spin, snap.facingYaw, this.freeze > 0 ? 0 : dt);
    this.flyTime += dt;
    this.flyPunch.progress = this.flyTime / this.flyLength;
    let zoom = specialPose(pose, rig.spin, snap) ??
      zoomPose(pose, rig.spin, snap, this.flyPunch.progress < 1 ? this.flyPunch : null);
    if (this.playing) {
      this.beats += dt / this.beatLength;
      playPose(pose, this.beats, Math.hypot(snap.velocity.x, snap.velocity.z) > 0.5);
      rig.spin.identity();
      this.flightWeight = 0;
      zoom = null;
    }
    if (!snap.pose.startsWith(ZOOM)) this.flyTime = Infinity;
    const striking = this.smear(this.freeze > 0 ? 0 : dt);
    this.freeze = Math.max(0, this.freeze - dt);
    // The float rides on the pose's drop, so the root and its floor stay at the capsule's feet.
    pose.drop -= motion.lift / (this.ctx.def.body.standingHeight / MODEL_HEIGHT);
    this.cape.update(pose, snap, dt, this.capeTuning, motion.side, zoom ?? moment ?? null);
    this.sparkle.update(dt, snap.pose === 'idle', this.face);
    this.eyes.update(dt, LASING.test(snap.pose));

    motion.tilt(rig.tilt).multiply(_bank.setFromAxisAngle(ROLL_AXIS, this.bank));
    // The strike snaps out to its contact; winding up and coming back are eased.
    // Sky Breaker's arms are up the moment he presses.
    const quick = striking || snap.pose.startsWith(`${SKY_BREAKER}.`) ? STRIKE_SHARPNESS : this.actions.busy ? RETURN_SHARPNESS
      : moment === undefined && zoom === undefined ? 1 : DODGE_SHARPNESS;
    const sharpness = anim.poseSharpness * quick;
    const alpha = 1 - Math.exp(-sharpness * dt);
    const blend = this.ctx.tuning.slide.slideTransitionTime;
    rig.apply(pose, alpha, blend > 0 ? 1 - Math.exp(-4 * dt / blend) : 1);
    if (snap.pose === 'slide') rig.settle(contacts);
    this.burstRings(snap);
    this.accelRings(snap, dt);
    this.rings.update(rig.root, dt);
    _centre.copy(snap.position).y += this.ctx.def.body.standingHeight * 0.5;
    _drift.copy(snap.velocity).normalize();
    this.ghosts.update(rig.root, snap.pose === FLANK, _centre, _drift, dt);
    this.stream(snap, dt);
    const charging = snap.pose === `${ZOOM}.accel` || snap.pose === `${ZOOM}.big`;
    this.glow.update(rig, charging, dt);
    this.beam.update(rig, dt);
    this.playBeat(dt);
    this.shock.update(rig.root, dt);
    this.meteor.update(rig.root, snap.pose === METEOR, snap.position, dt);
  }

  getSocket(name: Socket, out: Vector3): Vector3 { return this.rig.socket(name, out); }

  /** The guitar, and the notes round it. */
  private playBeat(dt: number): void {
    this.guitar.update(this.playing, dt);
    this.notes.update(this.rig.root, dt);
  }

  dispose(): void {
    this.unsubscribe();
    this.sparkle.dispose();
    this.eyes.dispose();
    this.streams.dispose();
    this.rings.dispose();
    this.ghosts.dispose();
    this.glow.dispose();
    this.beam.dispose();
    this.shock.dispose();
    this.meteor.dispose();
    this.notes.dispose();
    this.guitar.dispose();
    this.rig.dispose();
  }

  /** The flank smash and the launch punch: the big right, with the cross's swollen fist. */
  private bigPunch(duration: number): void {
    this.freeze = 0;
    this.actions.play(this.inFlight() ? FLYING_BIG_ACTION : BIG_ACTION, duration);
    this.punch.index = 1;
    this.punch.time = 0;
    this.punch.length = duration;
    this.cape.whip(1);
  }

  private inFlight(): boolean {
    return this.lastPose === FLIGHT || this.lastPose.startsWith(ZOOM);
  }

  private play(index: number, hand: 'L' | 'R', duration: number): void {
    const flying = this.inFlight();
    const set = flying ? FLYING_PUNCH_ACTIONS : PUNCH_ACTIONS;
    const action = set[index];
    if (!action) return;
    this.freeze = 0;
    this.actions.play(action, duration);
    this.punch.index = index;
    this.punch.time = 0;
    this.punch.length = duration;
    this.cape.whip(hand === 'L' ? -1 : 1);
  }

  private impact(move: { duration?: number; x?: number; y?: number; z?: number }, size: number, color?: number): void {
    this.freeze = move.duration ?? 0;
    _centre.set(move.x ?? 0, move.y ?? 0, move.z ?? 0);
    const yaw = this.rig.root.rotation.y;
    _normal.set(-Math.sin(yaw), 0, -Math.cos(yaw));
    _drift.copy(_normal).multiplyScalar(4);
    this.rings.burst(_centre, _normal, _drift, this.ringTuning.ringCount * size, size, color);
  }

  /** Swells the punching fist as it flies; true from the strike to the end of the hold. */
  private smear(dt: number): boolean {
    const { punch, rig } = this;
    const stroke = STROKES[punch.index];
    punch.time += dt;
    const p = stroke ? punch.time / punch.length : 1;
    const total = stroke ? stroke.windup + stroke.strike + stroke.recovery : 0;
    const e = stroke && p < 1 ? extension(p * total, stroke.windup, stroke.strike, stroke.recovery) : 0;
    for (const hand of ['L', 'R'] as const) {
      rig.swell(`hand${hand}`, stroke?.hand === hand ? 1 + SMEAR * Math.max(0, Math.min(1, e)) : 1);
    }
    if (!stroke || p >= 1) return false;
    return p * total >= stroke.windup && p * total <= stroke.windup + stroke.strike + stroke.recovery * 0.4;
  }

  /** Blends the flight pose over the movement pose, in and back out, and banks into turns. */
  private fly(snap: MotorSnapshot, dt: number): void {
    // Any move made out of flight keeps the flying position (its pose id ends in `.fly`).
    const inMove = snap.pose.endsWith('.fly');
    const flying = snap.pose === FLIGHT || inMove;
    // The zoom is its own pose from the first tick.
    if (snap.pose.startsWith(ZOOM) || snap.pose.startsWith(FLANK) || snap.pose.startsWith(METEOR) ||
      snap.pose.startsWith(SKY_BREAKER)) this.flightWeight = 0;
    const turn = this.yaw === null || dt <= 0 ? 0 : angleDelta(this.yaw, snap.facingYaw) / dt;
    this.yaw = snap.facingYaw;
    const max = MathUtils.degToRad(this.look.bankMax);
    // Zooming flat out, he leans into his turns too.
    const bank = snap.pose === FLIGHT || BANKING.test(snap.pose) ? MathUtils.clamp(turn * BANK_PER_TURN, -max, max) : 0;
    this.bank += (bank - this.bank) * (1 - Math.exp(-8 * dt));

    if (flying) {
      // A move arriving from flight is already past the take-off.
      this.flightTime = inMove ? Math.max(this.flightTime, 1) : this.flightWeight > 0 ? this.flightTime + dt : 0;
      this.flightWeight = 1;
      clearPose(this.flying);
      // Punching slows him, but he stays stretched out all the same.
      flightPose(this.flying, snap, this.flightTime, this.time, this.look, inMove || this.actions.busy);
    } else {
      this.flightWeight = Math.max(0, this.flightWeight - dt / this.look.landingBlend);
    }
    if (this.flightWeight > 0) {
      blendPose(this.pose, this.flying, MathUtils.smoothstep(this.flightWeight, 0, 1));
    }
  }

  /** The sonic ring again and again while the faster gear lasts. */
  private accelRings(snap: MotorSnapshot, dt: number): void {
    this.ringWait -= dt;
    const fast = snap.pose === `${ZOOM}.accel` || snap.pose === `${ZOOM}.big`;
    if (!fast || this.ringWait > 0 || snap.velocity.lengthSq() <= 1) return;
    this.ringWait = this.ringTuning.accelRingEvery;
    _centre.copy(snap.position).y += this.ctx.def.body.standingHeight * 0.5;
    _normal.copy(snap.velocity).normalize();
    this.rings.burst(_centre, _normal, _drift.copy(_normal).multiplyScalar(-8), 1, 2.2);
  }

  /** Side and back rolls leave rings in the roll's plane. Read from the pose, so remotes do too. */
  private burstRings(snap: MotorSnapshot): void {
    if (snap.pose === this.lastPose) return;
    this.lastPose = snap.pose;
    _centre.copy(snap.position).y += this.ctx.def.body.standingHeight * 0.6;
    // The sonic ring as he kicks into the faster gear.
    if (snap.pose === `${ZOOM}.accel` && snap.velocity.lengthSq() > 1) {
      _normal.copy(snap.velocity).normalize();
      this.rings.burst(_centre, _normal, _drift.copy(_normal).multiplyScalar(-8), 3, 2.2);
      return;
    }
    if (snap.pose === `${ZOOM}.burst` && snap.velocity.lengthSq() > 1) {
      _normal.copy(snap.velocity).normalize();
      this.rings.burst(_centre, _normal, _drift.copy(_normal).multiplyScalar(-6), this.ringTuning.ringCount);
      return;
    }
    const way = SPEEDY.exec(snap.pose)?.[1];
    if (!way) return;
    const sin = Math.sin(snap.facingYaw);
    const cos = Math.cos(snap.facingYaw);
    if (way === 'back') {
      _normal.set(cos, 0, -sin);
      _drift.set(-sin, 0, -cos).multiplyScalar(5);
    } else {
      _normal.set(-sin, 0, -cos);
      _drift.set(cos, 0, -sin).multiplyScalar(/right/i.test(way) ? -5 : 5);
      // A slip is a straight dash, so its rings stand across the way he goes.
      if (way.startsWith('slip')) _normal.set(cos, 0, -sin);
    }
    this.rings.burst(_centre, _normal, _drift, this.ringTuning.ringCount);
  }

  private stream(snap: MotorSnapshot, dt: number): void {
    const fast = snap.pose === `${ZOOM}.accel` || snap.pose === `${ZOOM}.big`;
    const zooming = fast || snap.pose === ZOOM || snap.pose === `${ZOOM}.burst` ||
      snap.pose === `${ZOOM}.carry`;
    const active = zooming || snap.pose === FLANK || snap.pose === FLIGHT || SPEEDY.test(snap.pose);
    if (active) STREAM_JOINTS.forEach((joint, i) => this.rig.jointPosition(joint, this.sources[i]!));
    this.streams.update(
      this.rig.root, this.sources, snap.velocity, active, fast ? 3.5 : zooming || snap.pose === FLANK ? 2 : 1, dt, this.streamTuning,
    );
  }
}
