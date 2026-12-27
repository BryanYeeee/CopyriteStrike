// The active sword and matching shape. 2 changes both, whoever leads.
import type { ButtonState } from '../../../input/actions';
import type { AbilityContext, AbilityModule, AbilityStatus } from '../../types';
import type { Duo } from '../duo/Duo';
import { PAIRS, type Pair } from './pairs';

export class Arsenal implements AbilityModule {
  readonly id = 'fnj.arsenal';
  private index = 0;
  private offReset!: () => void;
  private readonly state: AbilityStatus = { label: '', active: false, cooldown: 0 };

  init(ctx: AbilityContext): void {
    this.label(false);
    this.offReset = ctx.events.on('combat:reset', ({ target }) => {
      if (target === ctx.self.id) this.announce(ctx);
    });
  }

  get pair(): Pair { return PAIRS[this.index]!; }

  fixedUpdate(ctx: AbilityContext, button: Readonly<ButtonState>): void {
    if (button.pressed) {
      this.index = (this.index + 1) % PAIRS.length;
      this.announce(ctx);
    }
    this.label(!!ctx.module<Duo>('fnj.duo')?.jLeads);
  }

  private announce(ctx: AbilityContext): void {
    ctx.events.emit('ability:used', { ability: 'fnj.pair', variant: this.pair.id });
  }

  private label(jLeads: boolean): void {
    const { pair, state } = this;
    const next = PAIRS[(this.index + 1) % PAIRS.length]!;
    state.label = jLeads ? pair.shape : pair.sword;
    state.icon = jLeads ? pair.shapeIcon : pair.swordIcon;
    state.sub = jLeads ? next.shapeIcon : next.swordIcon;
    state.tint = pair.tint;
  }

  status(): AbilityStatus { return this.state; }

  reset(): void {
    this.index = 0;
    this.label(false);
  }

  dispose(): void { this.offReset(); }
}
