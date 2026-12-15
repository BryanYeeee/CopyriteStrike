import { AVATAR_ICONS } from './icons';
import { areAllies } from '../../combat/CombatWorld';
import type { TimedEffect } from '../../combat/CombatEffects';
import type { ButtonState } from '../../input/actions';
import { Cooldown } from '../Cooldown';
import type { AbilityContext, AbilityModule, AbilityStatus } from '../types';
import { ELEMENT_TINT, selection, title } from './ElementSelection';
import type { Element } from './movementProfiles';
import { SOUL_VISION_ID, type SoulVisionAbility } from './SoulVisionAbility';

export class GangAbility implements AbilityModule {
  readonly id = '4v4t4r.gang';
  readonly icon = AVATAR_ICONS.gang;
  private readonly cooldown = new Cooldown();
  private readonly shown: AbilityStatus = { label: 'G44NG', active: false, cooldown: 0 };
  private cast: Element = 'air';
  private left = 0;

  init(): void {}

  fixedUpdate(ctx: AbilityContext, button: Readonly<ButtonState>, dt: number): void {
    const t = ctx.module<SoulVisionAbility>(SOUL_VISION_ID)!.tuning;
    this.cooldown.tick(dt);
    this.left = Math.max(0, this.left - dt);
    const element = selection(ctx).element;
    if (button.pressed && this.cooldown.ready) {
      this.left = t.gangDuration;
      this.cast = element;
      this.cooldown.start(t.gangCooldown);
      const effect: TimedEffect = element === 'air' ? { kind: 'speed', magnitude: t.speed, duration: this.left }
        : element === 'water' ? { kind: 'regen', magnitude: t.regen / 2, interval: 0.5, duration: this.left }
        : element === 'fire' ? { kind: 'damageBoost', magnitude: t.offense, duration: this.left }
        : { kind: 'damageBuffer', magnitude: t.buffer, duration: this.left };
      for (const actor of ctx.combat.all) {
        if (actor === ctx.self || areAllies(ctx.self, actor)) ctx.combat.applyEffect(actor.id, ctx.self.id, effect);
      }
      ctx.events.emit('ability:used', { ability: this.id, variant: element });
    }
    this.shown.active = this.left > 0;
    this.shown.timer = this.left;
    this.shown.tint = ELEMENT_TINT[this.left > 0 ? this.cast : element];
    this.shown.label = this.left > 0 ? `G44NG · ${title(this.cast)}` : 'G44NG';
    this.shown.cooldown = this.cooldown.share;
  }

  status(): Readonly<AbilityStatus> { return this.shown; }
  reset(): void { this.left = 0; this.shown.active = false; this.shown.timer = 0; }
  dispose(): void { this.reset(); }
}
