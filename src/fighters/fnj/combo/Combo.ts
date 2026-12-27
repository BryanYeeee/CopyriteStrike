// LMB: the leader strikes, then the partner from their own spot.
import { MathUtils, Vector3 } from 'three';
import { areAllies } from '../../../combat/CombatWorld';
import type { Combatant, HitSpec } from '../../../combat/types';
import { angleDelta, clamp } from '../../../core/math';
import type { ButtonState } from '../../../input/actions';
import { facingDirection, yawFromDirection } from '../../../movement/states/common';
import { SOLIDS } from '../../../physics/collisionGroups';
import { createHit } from '../../../physics/PhysicsWorld';
import type { AbilityContext, AbilityModule, AbilityStatus } from '../../types';
import type { Arsenal } from '../arsenal/Arsenal';
import type { Duo } from '../duo/Duo';
import { VAULT } from '../duo/VaultState';
import { FIST, SLASH } from '../icons';
import { comboSection, type ComboTuning } from '../tuning';

const _origin = new Vector3();
const _point = new Vector3();
const _toward = new Vector3();
const _along = new Vector3();
const _wall = createHit();
const ATTACK_STATES = ['ground', 'air', 'slide', VAULT];
const SWORD_HEIGHT = 1.15;
const SHOULDER_HEIGHT = 0.79;
const FIST_SPARK = 0xff9a22;

export class Combo implements AbilityModule {
  readonly id = 'fnj.combo';
  private tuning!: ComboTuning;
  private offReset!: () => void;
  private readonly forward = new Vector3();
  private target: Combatant | null = null;
  private mark = 0;
  private elapsed = 0;
  /** Who led when this one began: the roles hold even if the player swaps in the middle. */
  private jLed = false;
  /** A press during a sword swap. */
  private buffered = false;
  // Hold timings through the swing so a panel edit cannot skip or repeat a hit.
  private windup = 0;
  private delay = 0;
  private recovery = 0;
  private readonly state: AbilityStatus = { label: 'Slash', icon: SLASH, active: false, cooldown: 0 };
  private readonly hit: HitSpec = { damage: 0, baseKnockback: 0, knockbackGrowth: 0, launchAngle: 0 };

  init(ctx: AbilityContext): void {
    this.tuning = ctx.tuning.register(comboSection, { owner: ctx.def.id });
    this.offReset = ctx.events.on('combat:reset', ({ target }) => {
      if (this.target?.id === target) this.forget();
    });
  }

  get attacking(): boolean { return this.state.active; }

  /** The leader hasn't hit yet, so a swap has to wait. */
  get contactPending(): boolean {
    return this.state.active && this.elapsed < this.windup;
  }

  fixedUpdate(ctx: AbilityContext, button: Readonly<ButtonState>, dt: number): void {
    const { motor } = ctx;
    const { state, tuning: t } = this;
    const duo = ctx.module<Duo>('fnj.duo')!;
    if (this.target) {
      this.mark -= dt;
      if (this.mark <= 0 || ctx.combat.get(this.target.id) !== this.target) this.forget();
    }
    state.label = duo.jLeads ? 'Punch' : 'Slash';
    state.icon = duo.jLeads ? FIST : SLASH;

    const canAttack = ATTACK_STATES.includes(motor.snapshot.stateId) && ctx.gate.allows('combo');
    if (!canAttack && state.active) this.cancel(ctx);
    const swapping = ctx.module<Arsenal>('fnj.arsenal')!.swapping;
    if (!canAttack) this.buffered = false;
    else if (swapping && button.pressed) this.buffered = true;
    if (!state.active && !swapping && canAttack && (button.pressed || button.held || this.buffered)) {
      this.buffered = false;
      this.jLed = duo.jLeads;
      this.elapsed = 0;
      this.windup = t.windup;
      this.delay = t.delay;
      this.recovery = t.recovery;
      state.active = true;
      this.forward.copy(ctx.intents.cameraForward).setY(0).normalize();
      ctx.gate.begin('combo', () => this.cancel(ctx));
    }
    if (state.active) this.advance(ctx, duo, dt);
    state.progress = this.target ? Math.min(1, this.mark / t.markTime) : undefined;
  }

  private advance(ctx: AbilityContext, duo: Duo, dt: number): void {
    const { windup, delay, recovery, state } = this;
    const yaw = this.track(ctx, dt);
    if (duo.jLeads === this.jLed) ctx.motor.face(yaw);
    const before = this.elapsed;
    this.elapsed += dt;
    if (before === 0) {
      this.strike(ctx, duo, false, false);
      ctx.events.emit('ability:used', {
        ability: 'fnj.windup', variant: this.jLed ? 'slash' : 'punch', duration: delay,
      });
    }
    if (before < delay && this.elapsed >= delay) this.strike(ctx, duo, true, false);
    if (before < windup && this.elapsed >= windup) this.strike(ctx, duo, false, true);
    const second = delay + windup;
    if (before < second && this.elapsed >= second) this.strike(ctx, duo, true, true);
    state.cooldown = Math.max(0, 1 - this.elapsed / (second + recovery));
    if (!state.cooldown) {
      state.active = false;
      ctx.gate.end('combo');
    }
  }

  /** Strikes follow the camera round, so holding LMB never locks the facing. */
  private track(ctx: AbilityContext, dt: number): number {
    const look = ctx.intents.cameraForward;
    const yaw = yawFromDirection(this.forward.x, this.forward.z);
    const limit = MathUtils.degToRad(this.tuning.turnRate) * dt;
    const next = yaw + clamp(angleDelta(yaw, yawFromDirection(look.x, look.z)), -limit, limit);
    facingDirection(next, this.forward);
    return next;
  }

  private strike(ctx: AbilityContext, duo: Duo, assist: boolean, contact: boolean): void {
    const punch = assist !== this.jLed;
    const t = this.tuning;
    const reach = punch ? t.fistReach : t.swordReach;
    const led = punch === duo.jLeads;
    _origin.copy(led ? ctx.self.position : duo.partner.position).y += punch ? SHOULDER_HEIGHT : SWORD_HEIGHT;
    const best = this.pick(ctx, reach, punch ? 0.72 : 0.35, assist);
    if (best) {
      _point.copy(best.position).y += Math.min(best.height * 0.6, _origin.y - best.position.y + 0.35);
    } else {
      // With nobody there, the partner strikes along its own lane.
      if (led) _along.copy(this.forward);
      else facingDirection(duo.partner.yaw, _along);
      const length = ctx.physics.raycast(_origin, _along, reach, SOLIDS, _wall) ? _wall.distance : reach;
      _point.copy(_origin).addScaledVector(_along, length);
    }
    const ability = punch ? 'fnj.punch' : 'fnj.slash';
    if (!contact) {
      const duration = this.windup + this.recovery;
      ctx.events.emit('ability:used', {
        ability, variant: best ? undefined : 'free', x: _point.x, y: _point.y, z: _point.z, duration, charge: this.windup / duration,
      });
      return;
    }
    if (!best) return;
    this.target = best;
    this.mark = t.markTime;
    this.hit.damage = punch ? t.fistDamage : t.swordDamage;
    // Keep the opener in reach for the delayed assist. The second contact launches.
    this.hit.baseKnockback = assist ? t.base : t.setupSpeed;
    this.hit.knockbackGrowth = assist ? t.growth : 0;
    this.hit.launchAngle = t.angle;
    this.hit.sparkColor = punch ? FIST_SPARK : ctx.module<Arsenal>('fnj.arsenal')!.pair.spark;
    ctx.combat.dealHit(best, this.hit, _toward.subVectors(_point, _origin), ctx.self.id, ability, _point);
  }

  /** The nearest enemy ahead of `_origin`. The assist prefers the mark, at any angle. */
  private pick(ctx: AbilityContext, reach: number, facing: number, assist: boolean): Combatant | null {
    let best: Combatant | null = null;
    let distance = Infinity;
    for (const c of ctx.combat.all) {
      if (c === ctx.self || areAllies(ctx.self, c)) continue;
      _point.copy(c.position).y += Math.min(c.height - c.radius, Math.max(c.radius, _origin.y - c.position.y));
      _toward.subVectors(_point, _origin);
      const d = _toward.length();
      if (d > reach + c.radius) continue;
      const marked = assist && c === this.target;
      if (!marked && (d >= distance || _toward.dot(this.forward) < d * facing)) continue;
      if (ctx.physics.raycast(_origin, _toward.normalize(), d, SOLIDS, _wall)) continue;
      best = c;
      distance = d;
      if (marked) break;
    }
    return best;
  }

  private forget(): void {
    this.target = null;
    this.mark = 0;
  }

  private cancel(ctx: AbilityContext): void {
    if (!this.state.active) return;
    this.state.active = false;
    this.state.cooldown = 0;
    ctx.gate.end('combo');
    ctx.events.emit('ability:used', { ability: 'fnj.cancel' });
  }

  status(): AbilityStatus { return this.state; }

  reset(): void {
    this.forget();
    this.state.active = this.buffered = false;
    this.state.cooldown = 0;
    this.state.progress = undefined;
  }

  dispose(): void { this.offReset(); }
}
