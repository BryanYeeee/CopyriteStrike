// RMB: lob the flask; it bursts into a splash and refills in the hand (docs/j-christ-kit.md §7).
import * as THREE from 'three';
import { blastDamage } from '../../../combat/blast';
import { chestOf } from '../../../combat/hitTests';
import type { Projectile, ProjectileKind } from '../../../combat/Projectiles';
import type { Combatant, HitSpec } from '../../../combat/types';
import type { ButtonState } from '../../../input/actions';
import type { AbilityContext, AbilityModule, AbilityStatus, PresentContext } from '../../types';
import { aimYaw, handPoint, towardAim } from '../aiming';
import type { PropHost } from '../propHost';
import { Splash } from '../vfx/Splash';
import { flaskKind } from './flaskKind';
import {
  holyWaterSection, wineSection, type FlaskTuning,
} from './tuning';
import { WATER_TO_WINE_ID, type FlaskMode, type WaterToWineAbility } from './WaterToWineAbility';

export const FLASK_ID = 'jchrist.flask';
/** The gate entry for the flask in flight or refilling. */
export const FLASK_OUT = 'flaskOut';
/** The aim pitch plus this gives the flask a lob (deg). */
const LOB = 6;
const FACE_TIME = 0.25;
/** Past its lifetime by this much, a flask that never burst is given up on (s). */
const LOST_MARGIN = 0.5;
/** The tumble: end-over-end turns per second. */
const TUMBLE = 1.5;

type Phase = 'ready' | 'flying' | 'refilling';
const UP = new THREE.Vector3(0, 1, 0);
const _from = new THREE.Vector3();
const _velocity = new THREE.Vector3();
const _dir = new THREE.Vector3();
const _centre = new THREE.Vector3();
const _chest = new THREE.Vector3();
const _pos = new THREE.Vector3();
const _side = new THREE.Vector3();
const _quat = new THREE.Quaternion();

export class FlaskAbility implements AbilityModule {
  readonly id = FLASK_ID;
  private context!: AbilityContext;
  private readonly tunings = {} as Record<FlaskMode, FlaskTuning>;
  private readonly kinds = {} as Record<FlaskMode, ProjectileKind>;
  private splash!: Splash;
  phase: Phase = 'ready';
  /** The mode of the flask that was thrown, while it is out. */
  private thrown: FlaskMode = 'holy';
  private projectile: Projectile | null = null;
  private serial = 0;
  private timer = 0;
  private facing = 0;
  private refillLeft = 0;
  private refillTime = 0;
  private shownPhase: Phase = 'ready';
  private snapProps = false;
  private off: (() => void) | null = null;
  private readonly shown: AbilityStatus = { label: 'HOLY WATER', cooldown: 0, active: false };
  private readonly splashHit: HitSpec = {
    damage: 0, baseKnockback: 0, knockbackGrowth: 0, launchAngle: 0,
  };

  get visual() {
    return this.splash.root;
  }

  init(ctx: AbilityContext): void {
    this.context = ctx;
    this.tunings.holy = ctx.tuning.register(holyWaterSection, { owner: ctx.def.id });
    this.tunings.wine = ctx.tuning.register(wineSection, { owner: ctx.def.id });
    this.kinds.holy = flaskKind('flaskHoly', this.tunings.holy, (p) => this.burst(p, 'holy'));
    this.kinds.wine = flaskKind('flaskWine', this.tunings.wine, (p) => this.burst(p, 'wine'));
    this.splash = new Splash(this.tunings.holy, this.tunings.wine);
    this.off = this.context.events.on('ability:used', ({ ability, variant, x, y, z }) => {
      if (ability !== FLASK_ID || x === undefined) return;
      this.splash.burst(variant === 'splashWine' ? 'wine' : 'holy', x, y!, z!);
    });
  }

  fixedUpdate(ctx: AbilityContext, button: Readonly<ButtonState>, dt: number): void {
    this.facing = Math.max(0, this.facing - dt);
    if (button.pressed && this.phase === 'ready' && ctx.gate.allows('flask')) this.throw(ctx);

    if (this.phase === 'flying') {
      this.timer += dt;
      if (this.timer > this.tunings[this.thrown].flaskLifetime + LOST_MARGIN) this.startRefill();
    } else if (this.phase === 'refilling') {
      this.refillLeft -= dt;
      if (this.refillLeft <= 0) {
        this.phase = 'ready';
        ctx.gate.end(FLASK_OUT);
        ctx.events.emit('ability:used', { ability: FLASK_ID, variant: 'refill', hand: 'R' });
      }
    }
    if (this.facing > 0) ctx.motor.face(aimYaw(ctx));
    this.refreshStatus(ctx);
  }

  status(): Readonly<AbilityStatus> {
    return this.shown;
  }

  reset(): void {
    if (this.projectile?.serial === this.serial) this.projectile.alive = false;
    this.projectile = null;
    this.phase = 'ready';
    this.refillLeft = 0;
    this.facing = 0;
    this.snapProps = true;
  }

  present({ presenter, alpha }: PresentContext, frameDt: number): void {
    this.splash.update(frameDt);
    const props = (presenter as Partial<PropHost>).props;
    if (!props) return;
    const flask = props.flask;
    if (this.snapProps) {
      props.reset();
      this.shownPhase = 'ready';
      this.snapProps = false;
    }
    if (this.phase !== this.shownPhase) {
      if (this.phase === 'flying') flask.prop.free(0.05);
      else if (this.phase === 'refilling') flask.prop.hide(0.05);
      else {
        props.holdFlask(0);
        flask.prop.show(0.2);
        flask.sparkle();
      }
      this.shownPhase = this.phase;
    }
    const p = this.projectile;
    if (this.phase !== 'flying' || !p || p.serial !== this.serial || !p.alive) return;
    _pos.lerpVectors(p.previous, p.position, alpha);
    _side.crossVectors(p.velocity, UP);
    if (_side.lengthSq() < 1e-6) _side.set(1, 0, 0);
    _quat.setFromAxisAngle(_side.normalize(), p.age * TUMBLE * Math.PI * 2);
    flask.prop.place(_pos, _quat, 1);
  }

  dispose(): void {
    this.off?.();
    this.splash.dispose();
  }

  private throw(ctx: AbilityContext): void {
    const mode = ctx.module<WaterToWineAbility>(WATER_TO_WINE_ID)?.mode ?? 'holy';
    const t = this.tunings[mode];
    const { position, facingYaw } = ctx.motor.snapshot;
    handPoint(position, facingYaw, ctx.def.body.standingHeight, 'R', _from);
    towardAim(ctx, _from, _dir);
    // A small lob: the aim's pitch plus a few degrees.
    const flat = Math.hypot(_dir.x, _dir.z);
    const pitch = Math.atan2(_dir.y, flat) + THREE.MathUtils.degToRad(LOB);
    if (flat > 1e-6) {
      _dir.set((_dir.x / flat) * Math.cos(pitch), Math.sin(pitch), (_dir.z / flat) * Math.cos(pitch));
    }
    _velocity.copy(_dir).multiplyScalar(t.flaskSpeed);
    this.projectile = ctx.projectiles.spawn(this.kinds[mode], _from, _velocity, ctx.def.id);
    this.serial = this.projectile.serial;
    this.thrown = mode;
    this.phase = 'flying';
    this.timer = 0;
    this.facing = FACE_TIME;
    ctx.gate.begin(FLASK_OUT);
    ctx.events.emit('ability:used', {
      ability: FLASK_ID, variant: mode === 'wine' ? 'throwWine' : 'throwHoly', hand: 'R',
    });
  }

  private burst(p: Projectile, mode: FlaskMode): void {
    const ctx = this.context;
    const t = this.tunings[mode];
    _centre.copy(p.position);
    const hit = this.splashHit;
    ctx.combat.forEachInRadius(_centre, t.splashRadius, ctx.def.id, (c: Combatant, distance) => {
      chestOf(c, _chest);
      _dir.copy(_chest).sub(_centre);
      hit.damage = blastDamage(distance, t.splashRadius, t.splashDamage, t.splashEdge);
      hit.baseKnockback = t.splashBaseKnockback;
      hit.knockbackGrowth = t.splashKnockbackGrowth;
      hit.launchAngle = t.splashLaunchAngle;
      ctx.combat.dealHit(c, hit, _dir, ctx.def.id, FLASK_ID, _chest);
    });
    ctx.events.emit('ability:used', {
      ability: FLASK_ID, variant: mode === 'wine' ? 'splashWine' : 'splashHoly',
      x: _centre.x, y: _centre.y, z: _centre.z,
    });
    this.startRefill();
  }

  private startRefill(): void {
    if (this.phase !== 'flying') return;
    this.phase = 'refilling';
    this.refillTime = this.refillLeft = this.tunings[this.thrown].refillTime;
  }

  private refreshStatus(ctx: AbilityContext): void {
    const mode = ctx.module<WaterToWineAbility>(WATER_TO_WINE_ID)?.mode ?? 'holy';
    this.shown.label = mode === 'wine' ? 'WINE' : 'HOLY WATER';
    this.shown.active = this.phase === 'flying';
    this.shown.cooldown = this.phase === 'flying' ? 1
      : this.phase === 'refilling' && this.refillTime > 0 ? this.refillLeft / this.refillTime : 0;
  }
}
