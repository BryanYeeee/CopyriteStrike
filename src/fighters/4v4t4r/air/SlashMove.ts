import { yawFromDirection } from '../../../movement/states/common';
import { selection } from '../ElementSelection';
import { STANCE_ID, type StanceAbility } from '../stance/StanceAbility';
import { Vector3 } from 'three';
import type { Projectile, ProjectileKind } from '../../../combat/Projectiles';
import { chestOf } from '../../../combat/hitTests';
import type { Combatant, HitSpec } from '../../../combat/types';
import type { ButtonState } from '../../../input/actions';
import type { AbilityContext, AbilityStatus, PresentContext } from '../../types';
import { shotDirection } from '../aiming';
import type { ElementMove } from '../elementMove';
import { ELEMENT_TINT } from '../ElementSelection';
import { AVATAR_ICONS } from '../icons';
import type { GesturePhase } from '../PressGesture';
import { SlashView } from './SlashView';
import type { AirTuning } from './tuning';

export const SLASH_KIND = '4v4t4r.slash';
/** After this long without a slash the diagonals start over (s). */
const RESET_AFTER = 1;
/** How far off her aim the second blade will bend to a target (rad). */
const FOLLOW = 0.7;
const UP = new Vector3(0, 1, 0);
const from = new Vector3();
const dir = new Vector3();
const chest = new Vector3();

/** Air's LMB: crescent blades on alternating diagonals; both on one target make an X-cut. */
export class SlashMove implements ElementMove {
  private readonly shown: AbilityStatus = {
    label: 'Wind Slash', cooldown: 0, active: false, icon: AVATAR_ICONS.air, tint: ELEMENT_TINT.air,
  };
  private readonly view = new SlashView();
  readonly visual = this.view.root;
  private readonly kind: ProjectileKind;
  /** When each diagonal last struck each target. */
  private readonly struck = new Map<string, [number, number]>();
  private time = 0;
  private wait = 0;
  private idle = RESET_AFTER;
  private next: 1 | -1 = 1;
  private armed = false;

  constructor(private readonly context: AbilityContext, private readonly tuning: AirTuning) {
    const t = tuning;
    const hit: HitSpec = {
      get damage() { return t.slashDamage; },
      get baseKnockback() { return t.slashKnockback; },
      get knockbackGrowth() { return t.slashGrowth; },
      get launchAngle() { return t.slashAngle; },
    };
    this.kind = {
      id: SLASH_KIND,
      get radius() { return t.slashRadius; },
      straightTime: 10,
      gravity: 0,
      get lifetime() { return t.slashLife; },
      hit,
      splat: false,
      look: 'hidden',
      onImpact: (p, _point, _normal, target) => { if (target) this.cut(p, target); },
    };
  }

  tick(_ctx: AbilityContext, dt: number): void {
    this.time += dt;
    this.wait = Math.max(0, this.wait - dt);
    this.idle += dt;
  }

  update(ctx: AbilityContext, _phase: GesturePhase, button: Readonly<ButtonState>): void {
    if (button.pressed) this.armed = true;
    if (selection(ctx).stance === 'fire') {
      this.shown.label = 'Flamethrower';
      this.shown.active = button.held;
      this.armed = false;
      if ((button.pressed || button.held) && ctx.gate.allows('primary')) {
        ctx.module<StanceAbility>(STANCE_ID)!.halo.flame(!button.pressed);
        ctx.motor.face(yawFromDirection(ctx.aim.dir.x, ctx.aim.dir.z));
        if (button.pressed) ctx.events.emit('ability:used', { ability: '4v4t4r.primary', variant: 'flame' });
      }
      return;
    }
    this.shown.label = 'Wind Slash';
    const pressed = button.pressed;
    if (!button.held) this.armed = false;
    this.shown.active = this.armed;
    if ((!this.armed && !pressed) || this.wait > 1e-9 || !ctx.gate.allows('primary')) return;
    if (this.idle >= RESET_AFTER) this.next = 1;
    const side = this.next;
    this.next = side === 1 ? -1 : 1;
    this.idle = 0;
    this.wait = 1 / this.tuning.slashRate;
    shotDirection(ctx, from, dir, side);
    this.follow(ctx, side);
    const blade = ctx.projectiles.spawn(this.kind, from, dir.multiplyScalar(this.tuning.slashSpeed), ctx.self.id);
    // Which diagonal it is.
    blade.power = side;
    ctx.events.emit('ability:used', { ability: '4v4t4r.primary', variant: side === 1 ? 'slashDown' : 'slashUp' });
  }

  cancel(): void {
    this.armed = this.shown.active = false;
  }

  reset(): void {
    this.cancel();
    this.struck.clear();
    this.wait = 0;
    this.idle = RESET_AFTER;
    this.next = 1;
    this.view.reset();
  }

  present(_ctx: PresentContext): void {
    this.view.update(this.context.projectiles);
  }

  status(): Readonly<AbilityStatus> { return this.shown; }

  private follow(ctx: AbilityContext, side: 1 | -1): void {
    for (const [id, times] of this.struck) {
      if (this.time - times[side > 0 ? 1 : 0] > this.tuning.xWindow) continue;
      const target = ctx.combat.get(id);
      if (!target) continue;
      chestOf(target, chest).addScaledVector(target.velocity, chest.distanceTo(from) / this.tuning.slashSpeed).sub(from);
      if (chest.angleTo(dir) < FOLLOW) dir.copy(chest).normalize();
    }
  }

  private cut(p: Projectile, target: Combatant): void {
    const ctx = this.context;
    const t = this.tuning;
    let times = this.struck.get(target.id);
    if (!times) this.struck.set(target.id, times = [-Infinity, -Infinity]);
    const mine = p.power > 0 ? 0 : 1;
    times[mine] = this.time;
    if (this.time - times[1 - mine]! > t.xWindow) return;
    times[0] = times[1] = -Infinity;
    const pop: HitSpec = {
      damage: t.xDamage, baseKnockback: 0, knockbackGrowth: 0, launchAngle: 90, fixedLaunch: t.xPop,
      stun: ctx.combat.stunFor(0.5, t.xPop),
    };
    ctx.combat.dealHit(target, pop, UP, ctx.self.id, '4v4t4r.xCut', chestOf(target, chest));
  }
}
