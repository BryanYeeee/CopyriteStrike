// 4: the Suit (F) or Blue Form (J). While one is on it owns every slot.
import type { ButtonState } from '../../../input/actions';
import type { AbilityContext, AbilityModule, AbilitySlot, AbilityStatus, HintAction } from '../../types';
import { BlueForm } from '../blue/BlueForm';
import type { Duo } from '../duo/Duo';
import { SUIT, WILD } from '../icons';
import { Suit } from '../suit/Suit';

const OFF: Readonly<AbilityStatus> = { label: '—', active: false, cooldown: 0 };

export class Forms implements AbilityModule {
  readonly id = 'fnj.forms';
  readonly suit = new Suit();
  readonly blue = new BlueForm();
  private readonly state: AbilityStatus = { label: 'Suit', icon: SUIT, active: false, cooldown: 0 };

  init(ctx: AbilityContext): void {
    this.suit.init(ctx);
    this.blue.init(ctx);
  }

  /** Changing, or changed: 1, 2 and 3 are off. */
  get busy(): boolean { return this.suit.phase !== 'off' || this.blue.busy; }
  /** The two are one body. */
  get merged(): boolean { return this.suit.grown; }

  fixedUpdate(ctx: AbilityContext, button: Readonly<ButtonState>, dt: number): void {
    const { blue, state, suit } = this;
    const duo = ctx.module<Duo>('fnj.duo')!;
    const { jLeads } = duo;
    if (!jLeads) suit.update(ctx, button, dt);
    else suit.cooldown.tick(dt);
    if (jLeads) blue.update(ctx, duo, button, dt);
    else blue.cooldown.tick(dt);
    const form = jLeads ? blue : suit;
    state.active = this.busy;
    state.cooldown = form.cooldown.share;
    state.timer = form.phase === 'on' ? Math.max(0, form.timeLeft) : undefined;
    state.icon = jLeads ? WILD : SUIT;
    state.label = form.noRoom ? 'No room' : jLeads ? (blue.phase === 'on' ? 'Go home' : 'Blue') : suit.phase === 'on' ? 'Split up' : 'Suit';
  }

  status(): AbilityStatus { return this.state; }

  slotStatus(slot: AbilitySlot): Readonly<AbilityStatus> | null {
    if (!this.busy || slot === 'd4') return null;
    return (this.suit.phase === 'on' && this.suit.moves.status(slot)) || this.blue.status(slot) || OFF;
  }

  hint(action: HintAction): string | null {
    if (this.suit.phase !== 'on') return null;
    return action === 'jump' ? 'Hold: elbow drop' : action === 'sprintDodge' ? 'Sprint' : null;
  }

  hudForm(): string | null { return this.merged ? 'suit' : this.blue.busy ? 'blue' : null; }
  statusTag(): string | null { return this.merged ? 'SUIT' : this.blue.busy ? 'BLUE' : null; }
  cameraScale(): number | null { return this.merged ? this.suit.tuning.cameraScale : this.blue.busy ? this.blue.tuning.cameraScale : null; }

  reset(): void {
    this.suit.reset();
    this.blue.reset();
    this.state.active = false;
    this.state.timer = undefined;
  }

  dispose(): void { this.suit.dispose(); }
}
