// 4: the Suit (F) or Blue Form (J; built from T141 on). While one is on it owns every slot.
import type { ButtonState } from '../../../input/actions';
import type { AbilityContext, AbilityModule, AbilitySlot, AbilityStatus, HintAction } from '../../types';
import type { Duo } from '../duo/Duo';
import { SUIT } from '../icons';
import { Suit } from '../suit/Suit';

const OFF: Readonly<AbilityStatus> = { label: '—', active: false, cooldown: 0 };

export class Forms implements AbilityModule {
  readonly id = 'fnj.forms';
  readonly suit = new Suit();
  private readonly state: AbilityStatus = { label: 'Suit', icon: SUIT, active: false, cooldown: 0 };

  init(ctx: AbilityContext): void { this.suit.init(ctx); }

  /** Changing, or changed: 1, 2 and 3 are off. */
  get busy(): boolean { return this.suit.phase !== 'off'; }
  /** The two are one body. */
  get merged(): boolean { return this.suit.grown; }

  fixedUpdate(ctx: AbilityContext, button: Readonly<ButtonState>, dt: number): void {
    const { state, suit } = this;
    const { jLeads } = ctx.module<Duo>('fnj.duo')!;
    if (!jLeads) suit.update(ctx, button, dt);
    else suit.cooldown.tick(dt);
    state.active = this.busy;
    state.cooldown = suit.cooldown.share;
    state.timer = suit.phase === 'on' ? Math.max(0, suit.timeLeft) : undefined;
    state.label = jLeads ? '—' : suit.noRoom ? 'No room' : 'Suit';
  }

  status(): AbilityStatus { return this.state; }

  slotStatus(slot: AbilitySlot): Readonly<AbilityStatus> | null {
    if (!this.busy || slot === 'd4') return null;
    return (this.suit.phase === 'on' && this.suit.moves.status(slot)) || OFF;
  }

  hint(action: HintAction): string | null {
    if (this.suit.phase !== 'on') return null;
    return action === 'jump' ? 'Hold: elbow drop' : action === 'sprintDodge' ? 'Sprint' : null;
  }

  hudForm(): string | null { return this.merged ? 'suit' : null; }
  statusTag(): string | null { return this.merged ? 'SUIT' : null; }
  cameraScale(): number | null { return this.merged ? this.suit.tuning.cameraScale : null; }

  reset(): void {
    this.suit.reset();
    this.state.active = false;
    this.state.timer = undefined;
  }

  dispose(): void { this.suit.dispose(); }
}
