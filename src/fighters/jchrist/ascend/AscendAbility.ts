// 1: rise straight up on his own power; again, end the rise early (docs/j-christ-kit.md §8).
import type { ButtonState } from '../../../input/actions';
import type { AbilityContext, AbilityModule, AbilityStatus } from '../../types';
import { JCHRIST_ICONS } from '../icons';
import { Cooldown } from '../../Cooldown';
import { AscendState, ASCEND_STATE } from './AscendState';
import { ascendSection, type AscendTuning } from './tuning';

export const ASCEND_ID = 'jchrist.ascend';
/** The gate entry, from entry until recovery starts. */
export const ASCEND_ACTION = 'ascend';

export class AscendAbility implements AbilityModule {
  readonly id = ASCEND_ID;
  readonly icon = JCHRIST_ICONS.ascend;
  private tuning!: AscendTuning;
  private state!: AscendState;
  private readonly cooldown = new Cooldown();
  private readonly shown: AbilityStatus = { label: 'Ascend', cooldown: 0, active: false };

  init(ctx: AbilityContext): void {
    this.tuning = ctx.tuning.register(ascendSection, { owner: ctx.def.id });
    this.state = new AscendState(this.tuning);
    ctx.motor.registerState(this.state);
  }

  fixedUpdate(ctx: AbilityContext, button: Readonly<ButtonState>, dt: number): void {
    this.cooldown.tick(dt);
    const inState = ctx.motor.snapshot.stateId === ASCEND_STATE;
    // The gate entry lasts while he gathers and rises, and no longer.
    if (ctx.gate.isRunning(ASCEND_ACTION) && !(inState && this.state.rising)) {
      ctx.gate.end(ASCEND_ACTION);
    }
    if (button.pressed) {
      if (inState && this.state.rising) this.state.endRise();
      else if (!inState && this.cooldown.ready && ctx.gate.allows(ASCEND_ACTION)) {
        ctx.gate.begin(ASCEND_ACTION);
        ctx.motor.requestState(ASCEND_STATE);
        this.cooldown.start(this.tuning.ascendCooldown);
        ctx.events.emit('ability:used', { ability: ASCEND_ID });
      }
    }
    this.shown.cooldown = this.cooldown.share;
    this.shown.active = inState && this.state.rising;
  }

  status(): Readonly<AbilityStatus> {
    return this.shown;
  }

  statusTag(): string | null {
    return this.shown.active ? 'ASCENDING' : null;
  }

  dispose(): void {}
}
