// 2: swap the flask's mode between holy water and wine (docs/characters/j-christ.md §7).
import type { ButtonState } from '../../../input/actions';
import type { AbilityContext, AbilityModule, AbilityStatus } from '../../types';
import { JCHRIST_ICONS } from '../icons';
import { Cooldown } from '../../Cooldown';
import { waterToWineSection, type WaterToWineTuning } from './tuning';

export const WATER_TO_WINE_ID = 'jchrist.waterToWine';
/** The gate entry that runs while the bottle is in the air. */
export const TOGGLE_ACTION = 'toggle';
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
  /** Seconds the bottle is still in the air; the flask is blocked until it is caught. */
  private animLeft = 0;
  private readonly shown: AbilityStatus = { label: 'Water to Wine', cooldown: 0, active: false };

  init(ctx: AbilityContext): void {
    this.tuning = ctx.tuning.register(waterToWineSection, { owner: ctx.def.id });
    this.context = ctx;
  }

  fixedUpdate(ctx: AbilityContext, button: Readonly<ButtonState>, dt: number): void {
    this.cooldown.tick(dt);
    if (this.animLeft > 0) {
      this.animLeft -= dt;
      if (this.animLeft <= 0 || !ctx.gate.isRunning(TOGGLE_ACTION)) this.endToss(ctx);
    }
    if (button.pressed && this.cooldown.ready && this.animLeft <= 0 && ctx.gate.allows(TOGGLE_ACTION)) {
      this.mode = this.mode === 'holy' ? 'wine' : 'holy';
      this.cooldown.start(this.tuning.toggleCooldown);
      this.animLeft = this.tuning.toggleAnimTime;
      ctx.gate.begin(TOGGLE_ACTION);
      ctx.events.emit('ability:used', { ability: this.id, variant: this.mode, hand: 'R' });
    }
    this.shown.cooldown = this.cooldown.share;
    this.shown.tint = this.mode === 'wine' ? WINE_TINT : HOLY_TINT;
  }

  status(): Readonly<AbilityStatus> {
    return this.shown;
  }

  /** The bottle model follows the mode at the toss's clap, which the presenter times. */
  reset(): void {
    // The mode is kept on respawn; cooldowns keep running.
    this.animLeft = 0;
    this.context?.gate.end(TOGGLE_ACTION);
  }

  private context?: AbilityContext;

  private endToss(ctx: AbilityContext): void {
    this.animLeft = 0;
    ctx.gate.end(TOGGLE_ACTION);
  }

  dispose(): void {}
}
