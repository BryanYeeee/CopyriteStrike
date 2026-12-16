import { AVATAR_ICONS } from './icons';
import type { ButtonState } from '../../input/actions';
import { Cooldown } from '../Cooldown';
import type { AbilityContext, AbilityModule, AbilityStatus } from '../types';
import { supportSection, type SupportTuning } from './tuning';

export const SOUL_VISION_ID = '4v4t4r.soulVision';

export class SoulVisionAbility implements AbilityModule {
  readonly id = SOUL_VISION_ID;
  readonly icon = AVATAR_ICONS.soul;
  private readonly cooldown = new Cooldown();
  private readonly shown: AbilityStatus = { label: '4V4T4R', active: false, cooldown: 0 };
  tuning!: SupportTuning;
  private left = 0;

  init(ctx: AbilityContext): void {
    this.tuning = ctx.tuning.register(supportSection, { owner: ctx.def.id });
  }

  fixedUpdate(ctx: AbilityContext, button: Readonly<ButtonState>, dt: number): void {
    this.cooldown.tick(dt);
    this.left = Math.max(0, this.left - dt);
    if (button.pressed && this.cooldown.ready) {
      this.left = this.tuning.revealDuration;
      this.cooldown.start(this.tuning.revealCooldown);
      ctx.events.emit('ability:used', { ability: this.id });
    }
    this.shown.active = this.left > 0;
    this.shown.timer = this.left;
    this.shown.cooldown = this.cooldown.share;
  }

  revealsCombatants(): boolean { return this.left > 0; }
  status(): Readonly<AbilityStatus> { return this.shown; }
  reset(): void { this.left = 0; this.shown.active = false; this.shown.timer = 0; }
  dispose(): void { this.reset(); }
}
