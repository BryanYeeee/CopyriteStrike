import { Group, Vector3 } from 'three';
import { areAllies } from '../../../combat/CombatWorld';
import { chestOf } from '../../../combat/hitTests';
import type { Combatant, HitSpec, Reel } from '../../../combat/types';
import type { ButtonState } from '../../../input/actions';
import { yawFromDirection } from '../../../movement/states/common';
import { SOLIDS } from '../../../physics/collisionGroups';
import { createHit } from '../../../physics/PhysicsWorld';
import { visible } from '../aiming';
import { Cooldown } from '../../Cooldown';
import type { AbilityContext, AbilityStatus, PresentContext } from '../../types';
import type { ElementMove } from '../elementMove';
import { ELEMENT_TINT, selection } from '../ElementSelection';
import { AVATAR_ICONS } from '../icons';
import type { GesturePhase } from '../../PressGesture';
import { BloodView } from './BloodView';
import { waterField } from './WaterField';

const UP = new Vector3(0, 1, 0);
const DOWN = new Vector3(0, -1, 0);
const eye = new Vector3();
const chest = new Vector3();
const above = createHit();

/** Water's 2: lift an enemy and pin it; again to slam it down. Airborne ones are slammed at once. */
export class BloodbendMove implements ElementMove {
  private readonly cooldown = new Cooldown();
  private readonly view = new BloodView();
  readonly visual: Group = this.view.root;
  private readonly shown: AbilityStatus = {
    label: 'Bloodbend', cooldown: 0, active: false, icon: AVATAR_ICONS.water, tint: ELEMENT_TINT.water,
  };
  private readonly reel: Reel = { point: new Vector3(), speed: 0, popUp: 0, stun: 0.35, timeLeft: 0 };
  private readonly slamming = new Set<string>();
  /** Seconds into the cast, or null. */
  private windup: number | null = null;
  private target: Combatant | null = null;
  private held: Combatant | null = null;
  /** The one just thrown down stays red a moment. */
  private thrown: Combatant | null = null;
  private redFor = 0;

  constructor(context: AbilityContext) {
    context.events.on('combat:slammed', ({ target }) => {
      if (!this.slamming.delete(target)) return;
      const c = context.combat.get(target);
      if (!c) return;
      context.combat.damagePercent(c, waterField(context).tuning.slamDamage, context.self.id, '4v4t4r.slamDown');
      context.events.emit('combat:explosion', {
        x: c.position.x, y: c.position.y + 0.2, z: c.position.z, radius: 2,
      });
    });
  }

  tick(ctx: AbilityContext, dt: number): void {
    this.cooldown.tick(dt);
    this.redFor = Math.max(0, this.redFor - dt);
    if (this.redFor === 0) this.thrown = null;
    const t = waterField(ctx).tuning;
    if (this.windup !== null) {
      this.windup += dt;
      selection(ctx).slow(0);
      if (this.windup >= t.bloodCast - 1e-9) this.release(ctx);
    }
    // The pin ran out, or something else took it.
    if (this.held && this.held.reel !== this.reel) {
      this.held = null;
      this.cooldown.start(t.bloodCooldown);
    }
    this.shown.label = this.held ? 'Slam' : 'Bloodbend';
    this.shown.cooldown = this.cooldown.share;
    this.shown.active = this.windup !== null || this.held !== null;
    this.shown.timer = this.held?.reel?.pinned ? this.reel.hold : undefined;
  }

  update(ctx: AbilityContext, _phase: GesturePhase, button: Readonly<ButtonState>): void {
    if (!button.pressed || this.windup !== null) return;
    if (this.held) {
      this.slam(ctx, this.held);
      return;
    }
    if (!this.cooldown.ready || !ctx.gate.allows('bloodCast')) return;
    const target = this.pick(ctx);
    if (!target) return;
    this.target = target;
    this.windup = 0;
    ctx.motor.face(yawFromDirection(target.position.x - ctx.self.position.x, target.position.z - ctx.self.position.z));
    ctx.gate.begin('bloodCast', () => this.cancel(ctx));
    ctx.events.emit('ability:used', {
      ability: '4v4t4r.technique', variant: 'bloodCast', duration: waterField(ctx).tuning.bloodCast,
    });
  }

  /** Only the cast can be lost; a target already pinned stays pinned. */
  cancel(ctx: AbilityContext): void {
    if (this.windup === null) return;
    this.windup = null;
    this.target = null;
    ctx.gate.end('bloodCast');
  }

  reset(): void {
    this.windup = null;
    this.target = null;
    if (this.held?.reel === this.reel) this.held.reel = null;
    this.held = null;
    this.slamming.clear();
    this.thrown = null;
    this.redFor = 0;
    this.view.reset();
  }

  present(_ctx: PresentContext, frameDt: number): void {
    this.view.update(frameDt, this.held ?? this.target ?? this.thrown);
  }

  status(): Readonly<AbilityStatus> { return this.shown; }

  /** Under the crosshair, else the one nearest the aim ray. */
  private pick(ctx: AbilityContext): Combatant | null {
    const t = waterField(ctx).tuning;
    eye.copy(ctx.self.position).y += ctx.self.height * 0.8;
    const fair = (c: Combatant): boolean => !areAllies(ctx.self, c)
      && c.position.distanceTo(ctx.self.position) <= t.bloodRange && visible(ctx, eye, c);
    const aimed = ctx.aim.target;
    if (aimed && fair(aimed)) return aimed;
    return ctx.combat.findInCone(eye, ctx.aim.dir, t.bloodAssist, t.bloodRange, ctx.self.id, fair);
  }

  private release(ctx: AbilityContext): void {
    const t = waterField(ctx).tuning;
    const target = this.target!;
    this.windup = null;
    this.target = null;
    ctx.gate.end('bloodCast');
    if (!target.grounded) {
      this.slam(ctx, target);
      return;
    }
    ctx.combat.damagePercent(target, t.liftDamage, ctx.self.id, '4v4t4r.lift');
    let height = t.liftHeight;
    chestOf(target, chest);
    const rise = chest.y - target.position.y;
    if (ctx.physics.raycast(chest, UP, height + target.height, SOLIDS, above)) {
      height = Math.max(0, Math.min(height, rise + above.distance - target.height - 0.5));
    }
    this.reel.point.copy(target.position).y += height;
    this.reel.speed = t.liftSpeed;
    this.reel.hold = t.liftHold;
    this.reel.pinned = false;
    this.reel.timeLeft = 2;
    target.reel = this.reel;
    this.held = target;
    ctx.events.emit('ability:used', { ability: '4v4t4r.technique', variant: 'bloodLift' });
  }

  private slam(ctx: AbilityContext, target: Combatant): void {
    const t = waterField(ctx).tuning;
    if (target.reel === this.reel) target.reel = null;
    this.held = null;
    this.cooldown.start(t.bloodCooldown);
    this.slamming.add(target.id);
    this.thrown = target;
    this.redFor = t.downTime;
    const hit: HitSpec = {
      damage: 0, baseKnockback: 0, knockbackGrowth: 0, launchAngle: -90, fixedLaunch: t.slamSpeed,
      stun: ctx.combat.stunFor(t.downTime, t.slamSpeed), landing: 'stick',
    };
    ctx.combat.dealHit(target, hit, DOWN, ctx.self.id, '4v4t4r.slam', chestOf(target, chest));
    ctx.events.emit('ability:used', { ability: '4v4t4r.technique', variant: 'bloodSlam' });
  }
}
