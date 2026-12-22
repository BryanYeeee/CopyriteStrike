import { earthField } from '../earth/EarthField';
import { Group, Vector3 } from 'three';
import { areAllies, createCombatHit } from '../../../combat/CombatWorld';
import type { Combatant, HitSpec } from '../../../combat/types';
import type { ButtonState } from '../../../input/actions';
import { yawFromDirection } from '../../../movement/states/common';
import { SOLIDS } from '../../../physics/collisionGroups';
import { createHit } from '../../../physics/PhysicsWorld';
import { Cooldown } from '../../Cooldown';
import type { AbilityContext, AbilityStatus, PresentContext } from '../../types';
import type { ElementMove } from '../elementMove';
import { ELEMENT_TINT, selection } from '../ElementSelection';
import { AVATAR_ICONS } from '../icons';
import type { GesturePhase } from '../../PressGesture';
import { LightningView } from './LightningView';

const world = createHit();
const body = createCombatHit();

/** Fire's 2: a slow windup, then a thin beam that lingers along a frozen aim. */
export class LightningMove implements ElementMove {
  private readonly cooldown = new Cooldown();
  private readonly view = new LightningView();
  readonly visual: Group = this.view.root;
  private readonly shown: AbilityStatus = {
    label: 'Lightning', cooldown: 0, active: false, icon: AVATAR_ICONS.lightning, tint: ELEMENT_TINT.fire,
  };
  private readonly from = new Vector3();
  private readonly to = new Vector3();
  private readonly dir = new Vector3();
  private readonly struck = new Set<string>();
  private readonly hit: HitSpec;
  private windup: number | null = null;
  private linger = 0;
  private owner?: Combatant;

  private readonly spares = (c: Combatant): boolean =>
    this.struck.has(c.id) || (!!this.owner && areAllies(this.owner, c));

  constructor(private readonly context: AbilityContext) {
    const t = () => selection(context).fire;
    this.hit = {
      get damage() { return t().strikeDamage; },
      get baseKnockback() { return t().strikeBase; },
      get knockbackGrowth() { return t().strikeGrowth; },
      get launchAngle() { return t().strikeAngle; },
      get stun() { return t().strikeStun; },
      effect: 'electric',
    };
  }

  tick(ctx: AbilityContext, dt: number): void {
    this.cooldown.tick(dt);
    const t = selection(ctx).fire;
    if (this.windup !== null) {
      this.windup += dt;
      selection(ctx).slow(t.strikeMove);
      ctx.motor.face(yawFromDirection(ctx.aim.dir.x, ctx.aim.dir.z));
      if (this.windup >= t.strikeWindup - 1e-9) this.release(ctx);
    } else if (this.linger > 0) {
      this.sweep(ctx);
      this.linger = Math.max(0, this.linger - dt);
    }
    this.shown.cooldown = this.cooldown.share;
    this.shown.active = this.windup !== null || this.linger > 0;
    this.shown.progress = this.windup === null ? undefined : Math.min(1, this.windup / t.strikeWindup);
  }

  update(ctx: AbilityContext, _phase: GesturePhase, button: Readonly<ButtonState>): void {
    if (!button.pressed || this.windup !== null || !this.cooldown.ready) return;
    if (!ctx.gate.allows('lightningWindup')) return;
    this.windup = 0;
    ctx.gate.begin('lightningWindup', () => this.cancel(ctx));
    ctx.events.emit('ability:used', {
      ability: '4v4t4r.technique', variant: 'lightningWindup', duration: selection(ctx).fire.strikeWindup,
    });
  }

  /** Before release this spends nothing. */
  cancel(ctx: AbilityContext): void {
    if (this.windup === null) return;
    this.windup = null;
    this.shown.active = false;
    this.shown.progress = undefined;
    ctx.gate.end('lightningWindup');
  }

  reset(): void {
    this.windup = null;
    this.linger = 0;
    this.shown.active = false;
    this.shown.progress = undefined;
    this.view.reset();
  }

  present({ presenter }: PresentContext, frameDt: number): void {
    const t = selection(this.context).fire;
    const charge = this.windup === null ? 0 : Math.min(1, this.windup / t.strikeWindup);
    this.view.update(presenter, frameDt, charge, this.linger > 0, this.from, this.to);
  }

  status(): Readonly<AbilityStatus> { return this.shown; }

  private release(ctx: AbilityContext): void {
    const t = selection(ctx).fire;
    this.windup = null;
    ctx.gate.end('lightningWindup');
    this.from.copy(ctx.self.position).y += ctx.self.height * 0.72;
    this.dir.copy(ctx.aim.point).sub(this.from);
    if (this.dir.dot(ctx.aim.dir) <= 0) this.dir.copy(ctx.aim.dir);
    this.dir.normalize();
    const blocked = ctx.physics.raycast(this.from, this.dir, t.strikeRange, SOLIDS, world);
    this.to.copy(this.from).addScaledVector(this.dir, blocked ? world.distance : t.strikeRange);
    if (blocked && world.collider !== null && !earthField(ctx).detonate(ctx, world.collider, this.dir)) {
      ctx.combat.damageCover(world.collider, t.strikeDamage);
    }
    this.struck.clear();
    this.linger = t.strikeLinger;
    this.cooldown.start(t.strikeCooldown);
    ctx.events.emit('ability:used', { ability: '4v4t4r.technique', variant: 'lightning' });
    this.sweep(ctx);
  }

  private sweep(ctx: AbilityContext): void {
    this.owner = ctx.self;
    const radius = selection(ctx).fire.strikeRadius;
    while (ctx.combat.sweep(this.from, this.to, radius, ctx.self.id, body, this.spares)) {
      const target = body.combatant!;
      this.struck.add(target.id);
      ctx.combat.dealHit(target, this.hit, this.dir, ctx.self.id, '4v4t4r.lightning', body.point);
    }
  }
}
