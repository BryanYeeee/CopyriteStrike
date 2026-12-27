// The active sword and matching shape. 2 changes both, whoever leads.
import type { ButtonState } from '../../../input/actions';
import type { AbilityContext, AbilityModule, AbilityStatus } from '../../types';
import type { Combo } from '../combo/Combo';
import type { Duo } from '../duo/Duo';
import type { Forms } from '../forms/Forms';
import type { HeavyMove } from '../heavy/HeavyMove';
import type { Special } from '../special/Special';
import { CHASES } from '../hud';
import { arsenalSection, type ArsenalTuning } from '../tuning';
import { PAIRS, type Pair } from './pairs';

const ROLLS = ['roll', 'airRoll'];

export class Arsenal implements AbilityModule {
  readonly id = 'fnj.arsenal';
  private tuning!: ArsenalTuning;
  private index = 0;
  private queued = false;
  private left = 0;
  private offReset!: () => void;
  private readonly state: AbilityStatus = { label: '', active: false, cooldown: 0 };

  init(ctx: AbilityContext): void {
    this.tuning = ctx.tuning.register(arsenalSection, { owner: ctx.def.id });
    this.label(false);
    this.offReset = ctx.events.on('combat:reset', ({ target }) => {
      if (target === ctx.self.id) this.announce(ctx);
    });
  }

  get pair(): Pair { return PAIRS[this.index]!; }

  /** The hands are busy: the next stroke waits. */
  get swapping(): boolean { return this.left > 0; }

  fixedUpdate(ctx: AbilityContext, button: Readonly<ButtonState>, dt: number): void {
    this.left = Math.max(0, this.left - dt);
    if (ctx.module<Forms>('fnj.forms')?.busy || ctx.module<Special>('fnj.special')?.launch.busy) this.queued = false;
    else if (button.pressed) this.queued = true;
    // A press waits for the leader's contact or J's big attack, RMB's cast or cleave, or the end of a roll.
    const wait = ctx.module<Combo>('fnj.combo')?.contactPending || ctx.module<HeavyMove>('fnj.heavy')?.holdsPair ||
      ROLLS.includes(ctx.motor.snapshot.stateId);
    if (this.queued && !wait) {
      this.queued = false;
      this.left = this.tuning.swapTime;
      this.index = (this.index + 1) % PAIRS.length;
      this.announce(ctx);
    }
    this.state.active = this.swapping;
    this.label(!!ctx.module<Duo>('fnj.duo')?.jLeads);
    // F has set someone up for the next sword, or J has just hit someone F can go after with it.
    const chase = ctx.module<HeavyMove>('fnj.heavy')?.chase;
    this.state.urgent = !!(chase || ctx.module<Combo>('fnj.combo')?.swapCue);
    if (!this.state.urgent) return;
    // The tile lights up in the next sword's colour.
    const next = PAIRS[(this.index + 1) % PAIRS.length]!;
    this.state.active = true;
    this.state.label = chase ? CHASES[next.id] : 'Swap!';
    this.state.tint = next.tint;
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
    this.index = this.left = 0;
    this.queued = this.state.active = this.state.urgent = false;
    this.label(false);
  }

  dispose(): void { this.offReset(); }
}
