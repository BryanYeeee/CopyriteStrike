// 2: swap the flask's mode between holy water and wine (docs/j-christ-kit.md §7).
import type { ButtonState } from '../../../input/actions';
import type { AbilityContext, AbilityModule, AbilityStatus, PresentContext } from '../../types';
import { JCHRIST_ICONS } from '../icons';
import { Cooldown } from '../../Cooldown';
import type { PropHost } from '../propHost';
import { waterToWineSection, type WaterToWineTuning } from './tuning';

export const WATER_TO_WINE_ID = 'jchrist.waterToWine';
export type FlaskMode = 'holy' | 'wine';
/** The HUD colours of the two modes: cyan water, burgundy wine. */
export const HOLY_TINT = '#5fd4f4';
export const WINE_TINT = '#d23a5c';

export class WaterToWineAbility implements AbilityModule {
  readonly id = WATER_TO_WINE_ID;
  readonly icon = JCHRIST_ICONS.swap;
  /** The next flask's mode. Read it at use time. */
  mode: FlaskMode = 'holy';
  private tuning!: WaterToWineTuning;
  private readonly cooldown = new Cooldown();
  private readonly shown: AbilityStatus = { label: 'Water to Wine', cooldown: 0, active: false };

  init(ctx: AbilityContext): void {
    this.tuning = ctx.tuning.register(waterToWineSection, { owner: ctx.def.id });
  }

  fixedUpdate(ctx: AbilityContext, button: Readonly<ButtonState>, dt: number): void {
    this.cooldown.tick(dt);
    if (button.pressed && this.cooldown.ready && ctx.gate.allows('toggle')) {
      this.mode = this.mode === 'holy' ? 'wine' : 'holy';
      this.cooldown.start(this.tuning.toggleCooldown);
      ctx.events.emit('ability:used', { ability: this.id, variant: this.mode, hand: 'R' });
    }
    this.shown.cooldown = this.cooldown.share;
    this.shown.tint = this.mode === 'wine' ? WINE_TINT : HOLY_TINT;
  }

  status(): Readonly<AbilityStatus> {
    return this.shown;
  }

  /** The liquid follows the mode. */
  present({ presenter }: PresentContext): void {
    (presenter as Partial<PropHost>).props?.flask.setMode(this.mode);
  }

  reset(): void {
    // The mode is kept on respawn; cooldowns keep running.
  }

  dispose(): void {}
}
