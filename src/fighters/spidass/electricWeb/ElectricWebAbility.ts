// 1: shoot a line of web, then run current down it (docs/spidass-kit.md §6).
import { Vector3 } from 'three';
import { createCombatHit } from '../../../combat/CombatWorld';
import { chestOf } from '../../../combat/hitTests';
import type { Combatant, HitSpec } from '../../../combat/types';
import type { ButtonState } from '../../../input/actions';
import { ShockWeb } from '../../../vfx/ShockWeb';
import type { AbilityContext, AbilityModule, AbilityStatus, PresentContext } from '../../types';
import { SPIDASS_ICONS } from '../icons';
import { faceAim, shotYaw, towardAim } from '../aiming';
import { isBusy } from '../busy';
import { Cooldown } from '../cooldown';
import { handPoint } from '../hands';
import { electricWebSection, type ElectricWebTuning } from './tuning';

export const ELECTRIC_ID = 'spidass.electricWeb';

/** How long the body stays turned to the shot (s). */
const FACE_TIME = 0.3;
const _dir = new Vector3();
const _chest = new Vector3();
const _socket = new Vector3();

export class ElectricWebAbility implements AbilityModule {
  readonly id = ELECTRIC_ID;
  private tuning!: ElectricWebTuning;
  private web!: ShockWeb;
  private readonly cooldown = new Cooldown();
  readonly icon = SPIDASS_ICONS.electricWeb;
  private readonly shown: AbilityStatus = { label: 'Zap', cooldown: 0, active: false };
  private facing = 0;
  /** The web in flight: seconds until the current arrives, where it runs, and who it stuck to. */
  private due = Infinity;
  private readonly from = new Vector3();
  private readonly end = new Vector3();
  private stuck: Combatant | null = null;
  private readonly touched = createCombatHit();
  private readonly hit: HitSpec = {
    damage: 0, baseKnockback: 0, knockbackGrowth: 0, launchAngle: 0, effect: 'electric',
  };

  get visual() {
    return this.web.root;
  }

  init(ctx: AbilityContext): void {
    this.tuning = ctx.tuning.register(electricWebSection, { owner: ctx.def.id });
    this.web = new ShockWeb(ctx.vfx);
  }

  fixedUpdate(ctx: AbilityContext, button: Readonly<ButtonState>, dt: number): void {
    this.cooldown.tick(dt);
    this.facing = Math.max(0, this.facing - dt);
    this.due -= dt;
    if (this.due <= 1e-9) this.shock(ctx);
    if (button.pressed && this.cooldown.ready && !isBusy(ctx.motor.snapshot.stateId)) {
      this.fire(ctx);
    }
    if (this.facing > 0) faceAim(ctx);
    this.shown.cooldown = this.cooldown.share;
    this.shown.active = this.facing > 0;
  }

  status(): Readonly<AbilityStatus> {
    return this.shown;
  }

  present({ presenter }: PresentContext, frameDt: number): void {
    if (!this.web.visible) return;
    if (this.stuck) chestOf(this.stuck, this.end); // the line follows who it is stuck to
    this.web.update(presenter.getSocket('handR', _socket), this.end, frameDt);
  }

  dispose(): void {
    this.web.dispose();
  }

  private fire(ctx: AbilityContext): void {
    const t = this.tuning;
    this.cooldown.start(t.cooldown);
    this.facing = FACE_TIME;
    const { position } = ctx.motor.snapshot;
    handPoint(position, shotYaw(ctx), ctx.def.body.standingHeight, 'R', this.from);
    const { target } = ctx.aim;
    this.stuck = target && chestOf(target, _chest).distanceTo(this.from) <= t.electricRange
      ? target : null;
    if (this.stuck) this.end.copy(_chest);
    else {
      // It always goes out: to whatever is under the crosshair, or as far as it reaches.
      towardAim(ctx, this.from, _dir);
      const reach = Math.min(t.electricRange, ctx.aim.point.distanceTo(this.from));
      this.end.copy(this.from).addScaledVector(_dir, reach);
    }
    this.due = t.webTravelTime;
    this.web.cast(t.webTravelTime);
    const { x, y, z } = this.end;
    ctx.events.emit('ability:used', { ability: ELECTRIC_ID, hand: 'R', x, y, z, duration: t.webTravelTime });
  }

  /** The current arrives: it takes whoever the web stuck to, or anyone touching the line. */
  private shock(ctx: AbilityContext): void {
    this.due = Infinity;
    const t = this.tuning;
    let victim = this.stuck;
    if (victim) chestOf(victim, this.end);
    else if (ctx.combat.sweep(this.from, this.end, t.webTouchRadius, ctx.self.id, this.touched)) {
      victim = this.touched.combatant;
    }
    if (!victim) return;
    this.hit.damage = t.electricDamage;
    this.hit.baseKnockback = t.electricBaseKnockback;
    this.hit.knockbackGrowth = t.electricKnockbackGrowth;
    this.hit.launchAngle = t.electricLaunchAngle;
    this.hit.stun = t.electricStun;
    _dir.copy(this.end).sub(this.from);
    ctx.combat.dealHit(
      victim, this.hit, _dir, ctx.self.id, ELECTRIC_ID, chestOf(victim, _chest),
    );
  }
}
