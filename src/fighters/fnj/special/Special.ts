// 3: the Aww Yeah punch (F), or launching F (J; built from T139 on).
import type { ButtonState } from '../../../input/actions';
import { Cooldown } from '../../Cooldown';
import type { AbilityContext, AbilityModule, AbilityStatus } from '../../types';
import { ATTACK_STATES } from '../actionRules';
import type { Combo } from '../combo/Combo';
import type { Duo } from '../duo/Duo';
import { HoldState } from '../duo/HoldState';
import { DOUBLE } from '../icons';
import { punchSection, type PunchTuning } from '../tuning';
import { DoublePunch } from './DoublePunch';

export class Special implements AbilityModule {
  readonly id = 'fnj.special';
  /** The Suit's changes use it too. */
  readonly hold = new HoldState();
  private readonly punch = new DoublePunch(this.hold);
  private readonly cooldown = new Cooldown();
  private tuning!: PunchTuning;
  private readonly state: AbilityStatus = { label: 'Aww Yeah', icon: DOUBLE, active: false, cooldown: 0 };

  init(ctx: AbilityContext): void {
    this.tuning = ctx.tuning.register(punchSection, { owner: ctx.def.id });
    ctx.motor.registerState(this.hold);
  }

  /** The two stand side by side, facing the same way. */
  get parallel(): boolean { return this.punch.busy; }

  fixedUpdate(ctx: AbilityContext, button: Readonly<ButtonState>, dt: number): void {
    const { cooldown, punch, state, tuning } = this;
    const { jLeads } = ctx.module<Duo>('fnj.duo')!;
    cooldown.tick(dt);
    if (button.pressed && !jLeads && cooldown.ready && !punch.busy && ctx.gate.allows('special') &&
      ATTACK_STATES.includes(ctx.motor.snapshot.stateId) && !ctx.module<Combo>('fnj.combo')?.serving) punch.begin(ctx, tuning);
    if (punch.update(ctx, tuning, dt)) cooldown.start(tuning.cooldown);
    state.active = punch.busy;
    state.cooldown = cooldown.share;
    state.label = jLeads ? '—' : 'Aww Yeah';
  }

  status(): AbilityStatus { return this.state; }

  reset(): void {
    this.punch.reset();
    this.state.active = false;
  }

  dispose(): void {}
}
