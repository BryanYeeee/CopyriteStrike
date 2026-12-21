// RMB (docs/characters/m-man.md §8): a hold zooms; a tap flanks an enemy, else bursts. While
// zooming, LMB throws fly-by punches, repeating while held; one asked for in the startup waits.
// Flying into an enemy picks them up (Carry); after long enough, the punch is charged (Charged).
import { MathUtils, Vector3 } from 'three';
import type { Combatant, CombatHit, HitSpec } from '../../../combat/types';
import type { ButtonState } from '../../../input/actions';
import type { CameraShift } from '../../../camera/ThirdPersonCamera';
import { Cooldown } from '../../Cooldown';
import { PressGesture } from '../../PressGesture';
import type { AbilityContext, AbilityModule, AbilitySlot, AbilityStatus } from '../../types';
import { FLIGHT } from '../flight';
import { HOVER } from '../laser/HoverState';
import { accelSection, type AccelTuning } from './accelTuning';
import { Carry } from './Carry';
import { Charged } from './Charged';
import { Flank } from './Flank';
import { FLANK } from './FlankState';
import { Grill } from './Grill';
import { burstSection, zoomSection, type BurstTuning, type ZoomTuning } from './tuning';
import { ZOOM, ZoomState, type ZoomEntry } from './ZoomState';

/** How long after the press a fly-by punch starts to connect, and stops (s). */
const STRIKE_FROM = 0.03;
const STRIKE_TO = 0.18;
/** The length of its pose (s). */
export const FLY_PUNCH_TIME = 0.3;
const STATES = ['ground', 'air', 'slide', FLIGHT, FLANK, HOVER];

const _dir = new Vector3();
const _flat = new Vector3();
const _at = new Vector3();
const _from = new Vector3();
const _to = new Vector3();

export class ZoomAbility implements AbilityModule {
  readonly id = ZOOM;
  private readonly shown: AbilityStatus = { label: 'Zoom', cooldown: 0, active: false };
  private tuning!: ZoomTuning;
  private burst!: BurstTuning;
  private state!: ZoomState;
  private ctx!: AbilityContext;
  private readonly gesture = new PressGesture();
  private readonly flank = new Flank();
  private readonly carry = new Carry();
  private accel!: AccelTuning;
  private readonly grill = new Grill(this.carry, () => this.state);
  /** Key 1 is heat vision's until it is let go. */
  private heatKey = false;
  private readonly charged = new Charged(() => this.accel, () => this.tuning, () => this.state);
  /** The tray's labels, rebuilt only when their number changes. */
  private readonly centred: CameraShift = { shoulder: 0, up: 0, centred: true };
  private readonly labels = { big: '', bigAt: -1, accel: '', accelAt: -1, in: '', inAt: -1 };
  private readonly cooldown = new Cooldown();
  private readonly interval = new Cooldown();
  /** Asked for and not yet begun. */
  private wanted: ZoomEntry | null = null;
  /** A zoom or burst is under way (or about to be, this tick). */
  private active = false;
  private hand: 'L' | 'R' = 'L';
  /** Seconds since the running fly-by punch began, or null. */
  private punching: number | null = null;
  /** LMB asked for a punch before he could throw it. */
  private queued = false;
  private readonly struck: Combatant[] = [];
  private readonly last = new Vector3();
  private readonly spec: HitSpec = { damage: 0, baseKnockback: 0, knockbackGrowth: 0, launchAngle: 0 };
  private readonly contact: CombatHit = { combatant: null, distance: 0, point: new Vector3() };

  init(ctx: AbilityContext): void {
    this.ctx = ctx;
    this.tuning = ctx.tuning.register(zoomSection, { owner: ctx.def.id });
    this.burst = ctx.tuning.register(burstSection, { owner: ctx.def.id });
    this.accel = ctx.tuning.register(accelSection, { owner: ctx.def.id });
    this.state = new ZoomState(this.tuning, this.burst, this.accel);
    ctx.motor.registerState(this.state);
    this.flank.init(ctx);
    this.carry.init(ctx, this.tuning);
    this.charged.init(ctx);
    this.grill.init(ctx);
  }

  fixedUpdate(ctx: AbilityContext, button: Readonly<ButtonState>, dt: number): void {
    this.cooldown.tick(dt);
    this.interval.tick(dt);
    this.flank.cooldown.tick(dt);
    this.carry.tick(dt);
    const snap = ctx.motor.snapshot;
    // Something else took the motor (a hit, a respawn) or the zoom ran out.
    if (this.active && snap.stateId !== ZOOM) this.stop();

    const phase = this.gesture.update(button, this.tuning.tapTime, 0);
    let flanked = false;
    // A zoom that has been let go is no obstacle to the next tap.
    const free = !this.active || this.state.ending;
    const behind = phase === 'tap' && free ? this.flank.find(ctx) : null;
    if (behind) {
      if (STATES.includes(snap.stateId) || snap.stateId === ZOOM) {
        flanked = this.flank.start(ctx, behind, () => this.stop());
        if (flanked && this.active) this.stop();
      }
    } else if (phase === 'tap' && this.cooldown.ready && !this.flank.active) this.wanted = 'burst';
    else if (phase === 'holdStart') this.wanted = 'zoom';
    else if (phase === 'holdRelease' || phase === 'cancel') {
      if (this.wanted === 'zoom') this.wanted = null;
      if (this.active) this.state.released = true;
      if (phase === 'holdRelease' && !this.grill.active) this.carry.throwAway(ctx);
    }

    // A hold out of a flank ends it and zooms from rest.
    if (this.wanted === 'zoom' && this.flank.active) this.flank.stop();
    // LMB during RMB's startup is for what RMB is about to do.
    const primary = ctx.buttons.raw('primary');
    if (!this.active && !this.flank.active && (button.held || this.wanted) && ctx.gate.allows('zoom')) {
      this.queued ||= primary.pressed || primary.held;
      ctx.buttons.claim('primary');
    }
    if (flanked && this.queued) {
      this.flank.queueSmash();
      this.queued = false;
    }
    this.flank.update(ctx, flanked);

    if (this.wanted && !this.active && STATES.includes(snap.stateId) && ctx.gate.allows('zoom')) {
      this.start(ctx, this.wanted);
    }
    else if (this.wanted === 'burst' && this.active && this.state.ending) {
      this.wanted = null;
      this.state.burstAgain();
      this.cooldown.start(this.burst.burstCooldown);
    }
    // A tap that can't burst now is dropped; a held zoom waits for its chance.
    if (this.wanted === 'burst') this.wanted = null;

    if (this.active) this.fly(ctx, dt);
    else if (!button.held && !this.wanted) this.queued = false;
    this.state.carrying = this.carry.holding;
    this.state.lasering = ctx.gate.isRunning('laser');
    this.charged.sync();
    if (this.heatKey) {
      this.heatKey = ctx.buttons.raw('d1').held;
      ctx.buttons.claim('d1');
    }
    this.shown.active = this.active || this.flank.active;
    this.shown.cooldown = Math.max(this.cooldown.share, this.flank.cooldown.share);
  }

  status(): Readonly<AbilityStatus> { return this.shown; }

  /** From the faster gear to the end of its punch, the camera sits square behind him. */
  cameraShift(): Readonly<CameraShift> | null {
    if (!this.active || this.ctx.motor.snapshot.stateId !== ZOOM) return null;
    if (this.state.accelTime <= 0 && this.state.phase !== 'endlag') return null;
    this.centred.up = this.accel.accelCameraUp;
    return this.centred;
  }

  /** Under the mouse: how long until the faster gear, while a zoom counts toward it. */
  private countdown(): string | null {
    if (!this.active || this.ctx.motor.snapshot.stateId !== ZOOM) return null;
    const left = this.state.accelIn;
    if (left === null) return null;
    const labels = this.labels;
    const at = Math.ceil(left * 10);
    if (at !== labels.inAt) labels.in = `Accel in ${((labels.inAt = at) / 10).toFixed(1)} s`;
    return labels.in;
  }

  slotLabel(slot: AbilitySlot): string | null {
    if (slot === 'd1') return this.carry.holding ? 'Heat' : null;
    const accel = this.active && this.state.accelTime > 0;
    const labels = this.labels;
    if (slot === 'secondary') {
      if (this.carry.holding) return 'Throw';
      if (!accel) return this.countdown();
      const at = Math.floor(this.state.accelTime * 10);
      if (at !== labels.accelAt) labels.accel = `Accel ${((labels.accelAt = at) / 10).toFixed(1)} s`;
      return labels.accel;
    }
    if (slot !== 'primary') return null;
    if (accel) {
      const at = Math.floor(this.state.charge * 10);
      if (at !== labels.bigAt) labels.big = `Big ×${((labels.bigAt = at) / 10).toFixed(1)}`;
      return labels.big;
    }
    if (this.flank.active) return 'Smash';
    return this.carry.holding ? 'Launch' : this.active ? 'Fly-by' : null;
  }

  reset(): void {
    this.stop();
    this.flank.stop();
    this.flank.cooldown.start(0);
    this.gesture.reset();
    this.queued = false;
    this.cooldown.start(0);
  }

  dispose(): void {}

  private start(ctx: AbilityContext, entry: ZoomEntry): void {
    this.wanted = null;
    this.active = true;
    this.punching = null;
    this.hand = 'L';
    this.last.copy(ctx.self.position);
    ctx.gate.begin('zoom', () => this.stop());
    ctx.motor.requestState(ZOOM, entry);
    if (entry === 'burst') this.cooldown.start(this.burst.burstCooldown);
  }

  private stop(): void {
    this.grill.reset(this.ctx);
    this.carry.drop();
    this.charged.reset();
    this.active = false;
    this.punching = null;
    this.ctx.gate.end('zoom');
  }

  /** While zooming: LMB is his, and whatever he flies into is swept for. */
  private fly(ctx: AbilityContext, dt: number): void {
    const { pressed, held } = ctx.buttons.raw('primary');
    ctx.buttons.claim('primary');
    const t = this.tuning;
    if (this.punching !== null) {
      this.punching += dt;
      if (this.punching >= FLY_PUNCH_TIME) this.punching = null;
    }
    const snap = ctx.motor.snapshot;
    // Heat vision has him: nothing else until it is over.
    if (this.grill.active) {
      this.queued = false;
      this.punching = null;
      this.grill.update(ctx, dt, ctx.buttons.raw('d1').held);
      return;
    }
    if (this.carry.holding && ctx.buttons.raw('d1').pressed) {
      this.heatKey = true;
      this.grill.start();
      return;
    }
    // With someone in his arms, LMB is the launch punch and nothing else.
    if (this.carry.holding) {
      this.queued = false;
      this.punching = null;
      this.carry.update(ctx, dt, pressed);
      this.last.copy(ctx.self.position);
      return;
    }
    const half = ctx.self.height / 2;
    _from.copy(this.last).y += half;
    _to.copy(ctx.self.position).y += half;
    this.last.copy(ctx.self.position);
    // With the beam on, he only flies: no punches, no pickups.
    if (ctx.gate.isRunning('laser')) {
      this.queued = false;
      this.punching = null;
      return;
    }
    // Hanging after the big one: nothing to do. In the accel phase, LMB and contact are the big one.
    const zooming = snap.stateId === ZOOM;
    const hanging = zooming && this.state.phase === 'endlag';
    if (hanging || (zooming && this.charged.armed)) {
      this.queued = false;
      this.punching = null;
      if (!hanging) this.charged.update(ctx, dt, pressed, _from, _to);
      return;
    }
    // Not until the windup is over; held, one follows another as each finishes.
    const ready = snap.stateId === ZOOM && snap.pose !== `${ZOOM}.windup`;
    if (pressed) this.queued = true;
    if (ready && this.interval.ready && (this.queued || (held && this.punching === null))) {
      this.queued = false;
      this.punching = 0;
      this.struck.length = 0;
      this.interval.start(t.flyPunchInterval);
      ctx.events.emit('ability:used', {
        ability: ZOOM, variant: 'punch', hand: this.hand, duration: FLY_PUNCH_TIME,
      });
      this.hand = this.hand === 'L' ? 'R' : 'L';
    }

    const live = this.punching !== null && this.punching >= STRIKE_FROM && this.punching <= STRIKE_TO;
    const radius = ctx.self.radius + t.pickupReach;
    if (!live) {
      // Flown into without a punch: into his arms.
      if (snap.pose === ZOOM && this.punching === null && !this.state.released &&
        ctx.combat.sweep(_from, _to, radius, ctx.self.id, this.contact) && this.contact.combatant) {
        this.carry.pick(ctx, this.contact.combatant, dt);
      }
      return;
    }
    const velocity = ctx.motor.snapshot.velocity;
    if (velocity.lengthSq() > 1) _dir.copy(velocity).normalize();
    else _dir.copy(ctx.intents.cameraForward);
    _at.copy(_to).addScaledVector(_dir, t.flyPunchReach);
    ctx.combat.forEachInRadius(_at, t.flyPunchRadius, ctx.self.id, this.strike);
    if (ctx.combat.sweep(_from, _to, radius, ctx.self.id, this.contact) && this.contact.combatant) {
      this.strike(this.contact.combatant);
    }
  }

  /** Once per punch per target, along the way he is flying. */
  private readonly strike = (target: Combatant): void => {
    if (this.struck.includes(target)) return;
    this.struck.push(target);
    this.carry.letBe();
    const t = this.tuning;
    const spec = this.spec;
    spec.damage = t.flyPunchDamage;
    spec.baseKnockback = t.flyPunchBase;
    spec.knockbackGrowth = t.flyPunchGrowth;
    // Never flatter than the lift unless he is diving, so they stay up to be caught again.
    const pitch = MathUtils.radToDeg(Math.asin(MathUtils.clamp(_dir.y, -1, 1)));
    spec.launchAngle = pitch < -20 ? pitch : Math.max(pitch, t.flyPunchLift);
    spec.stun = t.flyPunchStun;
    spec.landing = 'bounce';
    _flat.set(_dir.x, 0, _dir.z).normalize();
    _at.copy(target.position).y += target.height * 0.6;
    this.ctx.combat.dealHit(target, spec, _flat, this.ctx.self.id, ZOOM, _at);
  };
}
