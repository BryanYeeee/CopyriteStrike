import { STANCE_ID, type StanceAbility } from '../stance/StanceAbility';
import { Vector3 } from 'three';
import type { ProjectileKind } from '../../../combat/Projectiles';
import type { ButtonState } from '../../../input/actions';
import { Cooldown } from '../../Cooldown';
import type { AbilityContext, AbilityStatus } from '../../types';
import { shotDirection } from '../aiming';
import type { ElementMove } from '../elementMove';
import { ELEMENT_TINT, selection } from '../ElementSelection';
import { AVATAR_ICONS } from '../icons';
import type { GesturePhase } from '../../PressGesture';
import { applyBurn } from './burn';

export const PUNCH_KIND = '4v4t4r.punch';

const from = new Vector3();
const dir = new Vector3();

/** Alternating left jab and right cross, each throwing a small fireball. */
export class PunchMove implements ElementMove {
  private readonly cooldown = new Cooldown();
  private readonly shown: AbilityStatus = {
    label: 'Fire Punch', cooldown: 0, active: false, icon: AVATAR_ICONS.fire, tint: ELEMENT_TINT.fire,
  };
  private readonly kind: ProjectileKind;
  private hand: 'L' | 'R' = 'L';
  private idle = Infinity;
  /** A press with this element is in progress, or waiting its turn. */
  private armed = false;
  private queued = false;
  /** Seconds left growing the fireball in her fist, or null. */
  private charging: number | null = null;

  constructor(ctx: AbilityContext) {
    const t = () => selection(ctx).fire;
    const hit = {
      get damage() { return t().punchDamage; },
      get baseKnockback() { return t().punchBase; },
      get knockbackGrowth() { return t().punchGrowth; },
      get launchAngle() { return t().punchAngle; },
    };
    this.kind = {
      id: PUNCH_KIND,
      get radius() { return t().punchRadius; },
      get straightTime() { return t().punchLife; },
      get lifetime() { return t().punchLife; },
      gravity: 0, hit, splat: false, look: 'flame', tint: 0xff7a1a,
      onImpact: (_p, _point, _normal, target) => {
        if (target) applyBurn(ctx, t(), target.id);
      },
    };
  }

  tick(_ctx: AbilityContext, dt: number): void {
    this.cooldown.tick(dt);
    this.idle += dt;
    const grow = selection(_ctx).stanceTuning.chargeTime;
    this.shown.progress = this.charging === null ? undefined : Math.max(0, Math.min(1, 1 - this.charging / grow));
    if (this.charging === null) return;
    this.charging -= dt;
    if (this.charging > 1e-9) return;
    this.charging = null;
    shotDirection(_ctx, from, dir, this.hand === 'L' ? 1 : -1);
    _ctx.module<StanceAbility>(STANCE_ID)!.halo.fist(_ctx, from, dir);
  }

  update(ctx: AbilityContext, _phase: GesturePhase, button: Readonly<ButtonState>): void {
    if (button.pressed) this.armed = this.queued = true;
    if (!button.held) this.armed = false;
    this.shown.active = this.armed;
    const { stance } = selection(ctx);
    this.shown.label = stance === 'fire' ? 'Fire Fist' : stance === 'water' ? 'Smoke Punch' : 'Fire Punch';
    // A tap while something blocks her is dropped, not saved for later.
    if (!ctx.gate.allows('primary')) {
      this.queued = false;
      return;
    }
    if ((!this.armed && !this.queued) || !this.cooldown.ready) return;
    this.throwOne(ctx);
  }

  cancel(): void {
    this.armed = this.queued = this.shown.active = false;
    this.charging = null;
    this.shown.progress = undefined;
  }

  reset(): void {
    this.cancel();
    this.idle = Infinity;
  }

  status(): Readonly<AbilityStatus> { return this.shown; }

  private throwOne(ctx: AbilityContext): void {
    const t = selection(ctx).fire;
    if (this.idle >= t.punchReset) this.hand = 'L';
    const hand = this.hand;
    this.hand = hand === 'L' ? 'R' : 'L';
    this.idle = 0;
    this.queued = false;
    if (selection(ctx).stance === 'fire') {
      const big = selection(ctx).stanceTuning;
      this.cooldown.start(big.bigInterval);
      this.charging = big.chargeTime;
      ctx.events.emit('ability:used', { ability: '4v4t4r.primary', variant: 'punch', hand, duration: big.chargeTime });
      return;
    }
    this.cooldown.start(1 / t.punchRate);
    shotDirection(ctx, from, dir, hand === 'L' ? -1 : 1);
    ctx.projectiles.spawn(this.kind, from, dir.multiplyScalar(t.punchSpeed), ctx.self.id);
    ctx.events.emit('ability:used', { ability: '4v4t4r.primary', variant: 'punch', hand });
  }
}
