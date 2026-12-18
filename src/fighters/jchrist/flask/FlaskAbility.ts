// RMB: lob flasks; each bursts into a splash, and several can be in the air at once (docs/j-christ-kit.md §7).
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
import { SOLIDS } from '../../../physics/collisionGroups';
import { createHit } from '../../../physics/PhysicsWorld';
import { flaskKind } from './flaskKind';
import { fountainDistance, inInnerHalf, type Column } from './fountain';
import {
  holyWaterSection, wineSection, type FlaskTuning,
} from './tuning';
import { JCHRIST_ICONS } from '../icons';
import {
  HOLY_TINT, WATER_TO_WINE_ID, WINE_TINT, type FlaskMode, type WaterToWineAbility,
} from './WaterToWineAbility';

export const FLASK_ID = 'jchrist.flask';
/** The aim pitch plus this gives the flask a lob (deg). */
const LOB = 6;
const FACE_TIME = 0.25;
const TUMBLE = 1.5;
/** The tumble: end-over-end turns per second. */

type Phase = 'ready' | 'cooling';
/** How many flasks can be in the air at once (matches the flying props in JChristProps). */
export const MAX_FLYING = 10;
const UP = new THREE.Vector3(0, 1, 0);
const DOWN = new THREE.Vector3(0, -1, 0);
/** A burst this close above a floor pools on it (about chest height for a grounded enemy). */
const POOL_REACH = 1.4;
const _floor = createHit();
const _from = new THREE.Vector3();
const _velocity = new THREE.Vector3();
const _dir = new THREE.Vector3();
const _centre = new THREE.Vector3();
const _chest = new THREE.Vector3();
const _pos = new THREE.Vector3();
const _side = new THREE.Vector3();
const _quat = new THREE.Quaternion();

interface Flying {
  projectile: Projectile | null;
  serial: number;
  mode: FlaskMode;
  /** Whether its prop is currently out (set by present). */
  shown: boolean;
}

export class FlaskAbility implements AbilityModule {
  readonly id = FLASK_ID;
  private context!: AbilityContext;
  private readonly tunings = {} as Record<FlaskMode, FlaskTuning>;
  private readonly kinds = {} as Record<FlaskMode, ProjectileKind>;
  private splash!: Splash;
  /** 'cooling' is the short gap between throws; the hand flask is back after it. */
  phase: Phase = 'ready';
  private readonly flying: Flying[] = [];
  private facing = 0;
  private cooldownLeft = 0;
  private cooldownTime = 0;
  private shownPhase: Phase = 'ready';
  private snapProps = false;
  private off: (() => void) | null = null;
  private readonly shown: AbilityStatus = { label: 'HOLY WATER', cooldown: 0, active: false };
  private readonly column: Column = { x: 0, y: 0, z: 0, radius: 1, height: 1 };
  private readonly splashHit: HitSpec = {
    damage: 0, baseKnockback: 0, knockbackGrowth: 0, launchAngle: 0,
  };

  get visual() {
    return this.splash.root;
  }

  /** Flasks in the air right now. */
  get inFlight(): number {
    return this.flying.reduce((n, f) => n + (f.projectile ? 1 : 0), 0);
  }

  init(ctx: AbilityContext): void {
    this.context = ctx;
    for (let i = 0; i < MAX_FLYING; i++) {
      this.flying.push({ projectile: null, serial: 0, mode: 'holy', shown: false });
    }
    this.tunings.holy = ctx.tuning.register(holyWaterSection, { owner: ctx.def.id });
    this.tunings.wine = ctx.tuning.register(wineSection, { owner: ctx.def.id });
    this.kinds.holy = flaskKind('flaskHoly', this.tunings.holy, (p) => this.burst(p, 'holy'));
    this.kinds.wine = flaskKind('flaskWine', this.tunings.wine, (p) => this.burst(p, 'wine'));
    this.splash = new Splash(this.tunings.holy, this.tunings.wine);
    this.off = this.context.events.on('ability:used', ({ ability, variant, x, y, z }) => {
      if (ability !== FLASK_ID || x === undefined) return;
      if (!variant?.startsWith('splash')) return;
      this.splash.burst(variant.startsWith('splashWine') ? 'wine' : 'holy', x, y!, z!, variant.endsWith('Air'));
    });
  }

  fixedUpdate(ctx: AbilityContext, button: Readonly<ButtonState>, dt: number): void {
    this.facing = Math.max(0, this.facing - dt);
    if (this.phase === 'cooling') {
      this.cooldownLeft -= dt;
      if (this.cooldownLeft <= 0) this.phase = 'ready';
    }
    // Held: keep throwing every interval.
    if ((button.pressed || (button.held && this.phase === 'ready')) &&
      this.phase === 'ready' && ctx.gate.allows('flask')) this.throw(ctx);
    // A flask whose projectile has gone without bursting is given up on.
    for (const f of this.flying) {
      if (f.projectile && (!f.projectile.alive || f.projectile.serial !== f.serial)) f.projectile = null;
    }
    if (this.facing > 0) ctx.motor.face(aimYaw(ctx));
    this.refreshStatus(ctx);
  }

  status(): Readonly<AbilityStatus> {
    return this.shown;
  }

  reset(): void {
    for (const f of this.flying) {
      if (f.projectile?.serial === f.serial) this.context.projectiles.end(f.projectile);
      f.projectile = null;
    }
    this.phase = 'ready';
    this.cooldownLeft = 0;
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
      for (const f of this.flying) f.shown = false;
    }
    if (this.phase !== this.shownPhase) {
      if (this.phase === 'cooling') flask.prop.hide(0.05);
      else {
        props.holdFlask(0);
        flask.prop.show(0.12);
      }
      this.shownPhase = this.phase;
    }
    for (let i = 0; i < this.flying.length; i++) {
      const f = this.flying[i]!;
      const prop = props.flying[i]!;
      const p = f.projectile;
      if (!p) {
        if (f.shown) prop.prop.hide(0);
        f.shown = false;
        continue;
      }
      if (!f.shown) {
        prop.setMode(f.mode);
        prop.prop.show(0);
        f.shown = true;
      }
      _pos.lerpVectors(p.previous, p.position, alpha);
      _side.crossVectors(p.velocity, UP);
      if (_side.lengthSq() < 1e-6) _side.set(1, 0, 0);
      _quat.setFromAxisAngle(_side.normalize(), p.age * TUMBLE * Math.PI * 2);
      prop.prop.place(_pos, _quat, 1);
    }
  }

  dispose(): void {
    this.off?.();
    this.splash.dispose();
  }

  private throw(ctx: AbilityContext): void {
    const slot = this.flying.find((f) => !f.projectile);
    if (!slot) return;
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
    slot.projectile = ctx.projectiles.spawn(this.kinds[mode], _from, _velocity, ctx.self.id);
    slot.serial = slot.projectile.serial;
    slot.mode = mode;
    slot.shown = false;
    this.phase = 'cooling';
    this.cooldownLeft = this.cooldownTime = t.refillTime;
    this.facing = FACE_TIME;
    ctx.events.emit('ability:used', {
      ability: FLASK_ID, variant: mode === 'wine' ? 'throwWine' : 'throwHoly', hand: 'R',
    });
  }

  private burst(p: Projectile, mode: FlaskMode): void {
    const ctx = this.context;
    const slot = this.flying.find((f) => f.projectile === p && f.serial === p.serial);
    if (slot) slot.projectile = null;
    const t = this.tunings[mode];
    _centre.copy(p.position);
    const hit = this.splashHit;
    const column = this.column;
    column.x = _centre.x; column.y = _centre.y; column.z = _centre.z;
    column.radius = t.splashRadius; column.height = t.fountainHeight;
    // A cylinder: wide at the foot, as tall as the column. The capsule search covers its corners.
    const reach = Math.hypot(t.splashRadius, t.fountainHeight + 0.5);
    ctx.combat.forEachInRadius(_centre, reach, ctx.self.id, (c: Combatant) => {
      const distance = fountainDistance(column, c.position.x, c.position.y, c.position.z, c.height, c.radius);
      if (distance < 0) return;
      chestOf(c, _chest);
      _dir.copy(_chest).sub(_centre);
      hit.damage = blastDamage(distance, t.splashRadius, t.splashDamage, t.splashEdge);
      hit.baseKnockback = t.splashBaseKnockback;
      hit.knockbackGrowth = t.splashKnockbackGrowth;
      hit.launchAngle = inInnerHalf(distance, t.splashRadius) ? t.fountainLaunchAngle : t.splashLaunchAngle;
      ctx.combat.dealHit(c, hit, _dir, ctx.self.id, FLASK_ID, _chest);
    });
    // Floor close below: it pools there. Otherwise (an enemy in the air, a high wall) it only splashes.
    const floor = ctx.physics.raycast(_centre, DOWN, POOL_REACH, SOLIDS, _floor);
    ctx.events.emit('ability:used', {
      ability: FLASK_ID, variant: (mode === 'wine' ? 'splashWine' : 'splashHoly') + (floor ? '' : 'Air'),
      x: _centre.x, y: floor ? _centre.y - _floor.distance : _centre.y, z: _centre.z,
    });
  }

  private refreshStatus(ctx: AbilityContext): void {
    const mode = ctx.module<WaterToWineAbility>(WATER_TO_WINE_ID)?.mode ?? 'holy';
    this.shown.label = mode === 'wine' ? 'WINE' : 'HOLY WATER';
    this.shown.icon = mode === 'wine' ? JCHRIST_ICONS.wine : JCHRIST_ICONS.flask;
    this.shown.tint = mode === 'wine' ? WINE_TINT : HOLY_TINT;
    this.shown.active = this.inFlight > 0;
    this.shown.cooldown = this.phase === 'cooling' && this.cooldownTime > 0
      ? this.cooldownLeft / this.cooldownTime : 0;
  }
}
