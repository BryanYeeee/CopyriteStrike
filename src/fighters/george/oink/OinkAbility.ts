// RMB: Big Oink, a cone shove and a recoil engine (docs/characters/george-pig.md §7). The
// recoil is the point: it launches him, with three charges, a decay per oink in one airtime and
// a short recovery.
import * as THREE from 'three';
import { blastDamage } from '../../../combat/blast';
import { angleToPoint, chestOf } from '../../../combat/hitTests';
import type { HitSpec } from '../../../combat/types';
import type { ButtonState } from '../../../input/actions';
import type { AbilityContext, AbilityModule, AbilityStatus, PresentContext } from '../../types';
import { GEORGE_ICONS } from '../icons';
import { GEORGE_BODY_ID, type GeorgeBody } from '../GeorgeBody';
import { OinkWaves } from '../vfx/OinkWaves';
import { applyRecoil, oinkDirection, oinkRecoil } from './oinkMath';
import { oinkSection, type OinkTuning } from './tuning';

export const OINK_ID = 'george.oink';
/** The gate entry, for the recovery. */
export const OINK_ACTION = 'oink';
const GROUNDED_STATES = ['ground', 'george.hop', 'slide'];
const DEG = Math.PI / 180;
const _d = new THREE.Vector3();
const _origin = new THREE.Vector3();
const _chest = new THREE.Vector3();
const _push = new THREE.Vector3();
const _v = new THREE.Vector3();
const _dv = new THREE.Vector3();
const _end = new THREE.Vector3();

export class OinkAbility implements AbilityModule {
  readonly id = OINK_ID;
  readonly icon = GEORGE_ICONS.snout;
  private tuning!: OinkTuning;
  private readonly waves = new OinkWaves();
  charges = 0;
  private chargeProgress = 0;
  private startupLeft = -1;
  private recoveryLeft = 0;
  private bufferedFor = 0;
  /** Oinks since he last stood on the ground. */
  private airOinks = 0;
  private readonly hit: HitSpec = { damage: 0, baseKnockback: 0, knockbackGrowth: 0, launchAngle: 0 };
  private readonly shown: AbilityStatus = { label: 'OINK', cooldown: 0, active: false, tint: '#ff9fb4' };

  get visual(): THREE.Object3D {
    return this.waves.root;
  }

  init(ctx: AbilityContext): void {
    this.tuning = ctx.tuning.register(oinkSection, { owner: ctx.def.id });
    this.charges = this.tuning.oinkCharges;
  }

  fixedUpdate(ctx: AbilityContext, button: Readonly<ButtonState>, dt: number): void {
    const t = this.tuning;
    this.refill(dt);
    if (ctx.motor.snapshot.grounded) this.airOinks = 0;

    if (this.recoveryLeft > 0) {
      this.recoveryLeft -= dt;
      if (this.recoveryLeft <= 0) ctx.gate.end(OINK_ACTION);
    }
    if (button.pressed) this.bufferedFor = t.oinkBuffer;
    else this.bufferedFor = Math.max(0, this.bufferedFor - dt);

    if (this.startupLeft >= 0) {
      this.startupLeft -= dt;
      if (this.startupLeft <= 0) this.fire(ctx);
    } else if (this.bufferedFor > 0 && this.charges >= 1 && ctx.gate.allows(OINK_ACTION) &&
      ctx.module<GeorgeBody>(GEORGE_BODY_ID)?.form !== 'dino') { // RMB is the roar there
      this.bufferedFor = 0;
      this.startupLeft = t.oinkStartup;
      if (this.startupLeft <= 0) this.fire(ctx);
    }
    this.refreshStatus();
  }

  present(_ctx: PresentContext, frameDt: number): void {
    this.waves.update(frameDt);
  }

  status(): Readonly<AbilityStatus> {
    return this.shown;
  }

  reset(): void {
    this.startupLeft = -1;
    this.recoveryLeft = 0;
    this.bufferedFor = 0;
    this.airOinks = 0;
  }

  dispose(): void {
    this.waves.dispose();
  }

  /** One charge returns every `oinkChargeTime`, one at a time, on the ground or in the air. */
  private refill(dt: number): void {
    const t = this.tuning;
    this.charges = Math.min(this.charges, t.oinkCharges);
    if (this.charges >= t.oinkCharges) {
      this.chargeProgress = 0;
      return;
    }
    this.chargeProgress += dt;
    if (this.chargeProgress >= t.oinkChargeTime) {
      this.chargeProgress -= t.oinkChargeTime;
      this.charges++;
    }
  }

  private fire(ctx: AbilityContext): void {
    const t = this.tuning;
    this.startupLeft = -1;
    const body = ctx.module<GeorgeBody>(GEORGE_BODY_ID);
    if (!body) return;
    const snap = ctx.motor.snapshot;
    oinkDirection(ctx.aim.dir, t.oinkPitchGain, _d);
    // The snout: just ahead of the chest along the aimed direction.
    _origin.copy(snap.position).y += body.chestHeight();
    _origin.addScaledVector(_d, 0.35 * body.scale);
    this.shove(ctx);

    // The recoil.
    const grounded = GROUNDED_STATES.includes(snap.stateId);
    oinkRecoil(_d, t.oinkRecoil, t.oinkVerticalScale, t.oinkAirDecay, this.airOinks, grounded,
      t.oinkGroundLift, _push);
    _v.copy(snap.velocity);
    applyRecoil(_v, _push);
    ctx.motor.addVelocity(_dv.copy(_v).sub(snap.velocity));
    if (grounded) ctx.motor.requestState('air', { launched: true }); // no coyote jump after it
    else this.airOinks++;
    this.charges--;

    this.recoveryLeft = t.oinkRecovery;
    if (this.recoveryLeft > 0) ctx.gate.begin(OINK_ACTION); // cancels a mud scoop
    else {
      ctx.gate.begin(OINK_ACTION);
      ctx.gate.end(OINK_ACTION);
    }
    _end.copy(_origin).addScaledVector(_d, t.oinkRange);
    this.waves.fire(_origin, _d, t.oinkRange, t.oinkWaveScale);
    ctx.events.emit('ability:used', { ability: OINK_ID, x: _end.x, y: _end.y, z: _end.z });
  }

  /** Everyone whose chest is inside the cone is hit once. */
  private shove(ctx: AbilityContext): void {
    const t = this.tuning;
    const hit = this.hit;
    const elevation = Math.asin(THREE.MathUtils.clamp(_d.y, -1, 1)) / DEG;
    for (const c of ctx.combat.all) {
      if (c.id === ctx.self.id) continue;
      chestOf(c, _chest);
      const distance = _chest.distanceTo(_origin);
      if (distance > t.oinkRange || angleToPoint(_origin, _d, _chest) > t.oinkHalfAngle * DEG) continue;
      const k = 1 + (t.oinkEdge - 1) * (distance / t.oinkRange);
      hit.damage = blastDamage(distance, t.oinkRange, t.oinkDamage, t.oinkEdge);
      hit.baseKnockback = t.oinkKnockback * k;
      hit.knockbackGrowth = t.oinkKnockbackGrowth * k;
      hit.launchAngle = Math.max(t.oinkMinAngle, elevation);
      ctx.combat.dealHit(c, hit, _d, ctx.self.id, OINK_ID, _chest);
    }
  }

  private refreshStatus(): void {
    const t = this.tuning;
    let dots = '';
    for (let i = 0; i < t.oinkCharges; i++) dots += i < this.charges ? '●' : '○';
    this.shown.label = `OINK ${dots}`;
    this.shown.cooldown = this.charges < t.oinkCharges ? 1 - this.chargeProgress / t.oinkChargeTime : 0;
    this.shown.active = this.recoveryLeft > 0;
  }
}
