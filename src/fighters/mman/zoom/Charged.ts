// The charged punch (docs/characters/m-man.md §8.5). Flying into someone in the accel phase lands
// it. LMB instead winds up like a pitcher: connect just as the throw finishes and it hits far harder.
import { MathUtils, Vector3 } from 'three';
import type { Combatant, CombatHit, HitSpec } from '../../../combat/types';
import type { AbilityContext } from '../../types';
import type { AccelTuning } from './accelTuning';
import { endlagFor, hitstopFor } from './charge';
import type { ZoomTuning } from './tuning';
import type { ZoomState } from './ZoomState';

export const CHARGED = 'mman.charged';
/** Share of the swing's pose spent winding up: the arm comes through from here. */
export const RELEASE = 0.75;
const RED = 0xff2a1f;

const _dir = new Vector3();
const _flat = new Vector3();
const _at = new Vector3();

export class Charged {
  private ctx!: AbilityContext;
  /** Seconds the swing has been live, or null. */
  private swinging: number | null = null;
  private victim: Combatant | null = null;
  private readonly spec: HitSpec = { damage: 0, baseKnockback: 0, knockbackGrowth: 0, launchAngle: 0 };
  private readonly contact: CombatHit = { combatant: null, distance: 0, point: new Vector3() };

  constructor(
    private readonly tuning: () => AccelTuning,
    private readonly zoom: () => ZoomTuning,
    private readonly state: () => ZoomState,
  ) {}

  /** Swinging, or ready to: the zoom's LMB and contacts are this punch's. */
  get armed(): boolean {
    const state = this.state();
    return this.swinging !== null || (state.phase === 'zoom' && state.accelTime > 0 && !state.lasering);
  }

  init(ctx: AbilityContext): void { this.ctx = ctx; }

  /** `from`–`to` is the path he covered this tick. */
  update(ctx: AbilityContext, dt: number, pressed: boolean, from: Vector3, to: Vector3): void {
    const state = this.state();
    const t = this.tuning();
    if (this.swinging === null && pressed) {
      this.swinging = 0;
      state.swinging = true;
      ctx.events.emit('ability:used', { ability: CHARGED, variant: 'swing', hand: 'R' });
    } else if (this.swinging !== null) this.swinging += dt;

    const aimed = this.swinging !== null;
    // The throw finishes at the windup's end: the moment to meet them, a little either side.
    const live = aimed && this.swinging! >= t.swingWindup - t.perfectLeeway - 1e-9;
    if (aimed) state.swingShare = Math.min(1, this.swinging! / t.swingWindup);
    const velocity = ctx.motor.snapshot.velocity;
    if (aimed || velocity.lengthSq() <= 1) _dir.copy(ctx.intents.cameraForward).normalize();
    else _dir.copy(velocity).normalize();
    const z = this.zoom();
    this.victim = null;
    if (ctx.combat.sweep(from, to, ctx.self.radius + z.pickupReach, ctx.self.id, this.contact)) {
      this.victim = this.contact.combatant;
    }
    // The arm reaches ahead of him only as it comes through.
    if (!this.victim && live) {
      _at.copy(to).addScaledVector(_dir, z.flyPunchReach);
      ctx.combat.forEachInRadius(_at, z.flyPunchRadius, ctx.self.id, this.pick);
    }
    if (this.victim) this.land(ctx, this.victim, live);
    else if (live && this.swinging! >= t.swingWindup + t.perfectLeeway) this.end(ctx, state.charge);
  }

  /** Per tick: the gate opens again once the endlag is over. */
  sync(): void {
    if (this.ctx.gate.isRunning('charged') && this.state().phase !== 'endlag') this.ctx.gate.end('charged');
  }

  reset(): void {
    this.swinging = null;
    this.ctx.gate.end('charged');
  }

  private readonly pick = (target: Combatant): void => { this.victim ??= target; };

  private land(ctx: AbilityContext, target: Combatant, timed: boolean): void {
    const t = this.tuning();
    const state = this.state();
    const m = state.charge;
    const extra = Math.max(0, ctx.motor.snapshot.velocity.length() - this.zoom().zoomSpeed);
    const spec = this.spec;
    spec.damage = t.bigDamage * m;
    const bonus = timed ? t.swingBonus : 1;
    spec.baseKnockback = (t.bigBase * m + t.speedGain * extra) * bonus;
    spec.knockbackGrowth = t.bigGrowth * m * bonus;
    spec.launchAngle = MathUtils.radToDeg(Math.asin(MathUtils.clamp(_dir.y, -1, 1)));
    spec.landing = 'bounce';
    spec.sparkColor = timed ? RED : undefined;
    _flat.set(_dir.x, 0, _dir.z).normalize();
    _at.copy(target.position).y += target.height * 0.6;
    ctx.combat.dealHit(target, spec, _flat, ctx.self.id, CHARGED, _at);
    const stop = hitstopFor(m, t.bigHitstop, t.hitstopMax);
    this.end(ctx, m, stop);
    ctx.events.emit('ability:used', {
      ability: CHARGED, variant: timed ? 'perfect' : 'hit', duration: stop, x: _at.x, y: _at.y, z: _at.z,
    });
  }

  private end(ctx: AbilityContext, m: number, freeze = 0): void {
    const t = this.tuning();
    this.swinging = null;
    this.state().startEndlag(endlagFor(m, t.bigEndlag, t.endlagMax), freeze);
    ctx.gate.begin('charged');
  }
}
