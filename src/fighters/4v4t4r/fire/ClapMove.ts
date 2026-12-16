import { Vector3 } from 'three';
import { areAllies } from '../../../combat/CombatWorld';
import { chestOf } from '../../../combat/hitTests';
import type { Combatant, HitSpec } from '../../../combat/types';
import type { ButtonState } from '../../../input/actions';
import { facingDirection } from '../../../movement/states/common';
import { Cooldown } from '../../Cooldown';
import type { AbilityContext, AbilityStatus, PresentContext } from '../../types';
import type { ElementMove } from '../elementMove';
import { ELEMENT_TINT, selection } from '../ElementSelection';
import { AVATAR_ICONS } from '../icons';
import type { GesturePhase } from '../PressGesture';
import { ElementCurtain } from '../vfx/elementCurtain';
import { applyBurn } from './burn';
import type { FireTuning } from './tuning';

const out = new Vector3();
const chest = new Vector3();

/** Grounded RMB: a short windup, then a ring of fire that sweeps out from where she clapped. */
export class ClapMove implements ElementMove {
  /** Shared with the fire dive. */
  readonly cooldown = new Cooldown();
  private readonly ring = new ElementCurtain();
  readonly visual = this.ring.mesh;
  private readonly center = new Vector3();
  private readonly struck = new Set<string>();
  private readonly shown: AbilityStatus = {
    label: 'Fire Clap', cooldown: 0, active: false, icon: AVATAR_ICONS.fire, tint: ELEMENT_TINT.fire,
  };
  private readonly hit: HitSpec;
  private readonly context: AbilityContext;
  /** Seconds into the windup, or null. */
  private windup: number | null = null;
  /** Seconds the ring has been travelling, or null. */
  private age: number | null = null;

  constructor(ctx: AbilityContext) {
    this.context = ctx;
    const t = () => selection(ctx).fire;
    this.hit = {
      get damage() { return t().clapDamage; },
      get baseKnockback() { return t().clapBase; },
      get knockbackGrowth() { return t().clapGrowth; },
      get launchAngle() { return t().clapAngle; },
    };
  }

  tick(ctx: AbilityContext, dt: number): void {
    this.cooldown.tick(dt);
    this.shown.cooldown = this.cooldown.share;
    const t = selection(ctx).fire;
    if (this.windup !== null) {
      this.windup += dt;
      if (this.windup >= t.clapWindup - 1e-9) this.release(ctx, t);
    } else if (this.age !== null) {
      this.age += dt;
      this.sweep(ctx, t);
      if (this.age >= t.clapTime - 1e-9) {
        this.age = null;
        this.shown.active = false;
      }
    }
  }

  update(ctx: AbilityContext, _phase: GesturePhase, button: Readonly<ButtonState>): void {
    if (!button.pressed || this.windup !== null || !this.cooldown.ready) return;
    // In the air this press belongs to the dive.
    if (!ctx.motor.snapshot.grounded || !ctx.gate.allows('secondary') || !ctx.gate.allows('clap')) return;
    const t = selection(ctx).fire;
    this.windup = 0;
    this.shown.active = true;
    ctx.gate.begin('clap', () => this.cancel(ctx));
    ctx.events.emit('ability:used', { ability: '4v4t4r.secondary', variant: 'clap', duration: t.clapWindup });
  }

  /** A switch or a hit before the hands meet loses the clap; a ring already out carries on. */
  cancel(ctx: AbilityContext): void {
    if (this.windup === null) return;
    this.windup = null;
    this.shown.active = false;
    ctx.gate.end('clap');
  }

  reset(): void {
    this.windup = this.age = null;
    this.shown.active = false;
    this.ring.reset();
  }

  present(_ctx: PresentContext, frameDt: number): void {
    if (this.age === null) {
      this.ring.mesh.visible = false;
      return;
    }
    const t = selection(this.context).fire;
    this.ring.mesh.visible = true;
    this.ring.mesh.position.copy(this.center);
    this.ring.update(frameDt, t.clapTime - this.age, this.radius(t) - t.clapThickness / 2,
      t.clapThickness, t.clapHeight, false);
  }

  status(): Readonly<AbilityStatus> { return this.shown; }

  private radius(t: FireTuning): number {
    return t.clapStart + (t.clapRadius - t.clapStart) * Math.min(1, (this.age ?? 0) / t.clapTime);
  }

  private release(ctx: AbilityContext, t: FireTuning): void {
    this.windup = null;
    this.age = 0;
    this.center.copy(ctx.self.position);
    this.struck.clear();
    this.ring.reset();
    this.cooldown.start(t.ringCooldown);
    ctx.gate.end('clap');
    this.sweep(ctx, t);
  }

  /** Each enemy the band passes over, once. */
  private sweep(ctx: AbilityContext, t: FireTuning): void {
    const radius = this.radius(t);
    for (const c of ctx.combat.all) {
      if (c.id === ctx.self.id || areAllies(ctx.self, c) || this.struck.has(c.id)) continue;
      if (this.inBand(c, radius, t)) this.strike(ctx, t, c);
    }
  }

  private inBand(c: Combatant, radius: number, t: FireTuning): boolean {
    const distance = Math.hypot(c.position.x - this.center.x, c.position.z - this.center.z);
    return distance - c.radius <= radius && distance + c.radius >= radius - t.clapThickness
      && c.position.y <= this.center.y + t.clapHeight && c.position.y + c.height >= this.center.y;
  }

  private strike(ctx: AbilityContext, t: FireTuning, c: Combatant): void {
    this.struck.add(c.id);
    out.set(c.position.x - this.center.x, 0, c.position.z - this.center.z);
    if (out.lengthSq() < 1e-6) facingDirection(ctx.self.facingYaw, out);
    else out.normalize();
    ctx.combat.dealHit(c, this.hit, out, ctx.self.id, '4v4t4r.clap', chestOf(c, chest));
    applyBurn(ctx, t, c.id);
  }
}
