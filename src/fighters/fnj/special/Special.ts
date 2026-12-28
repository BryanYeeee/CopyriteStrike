// 3: the Aww Yeah punch (F), or launching F (J).
import type { ButtonState } from '../../../input/actions';
import { Cooldown } from '../../Cooldown';
import type { AbilityContext, AbilityModule, AbilitySlot, AbilityStatus, HintAction } from '../../types';
import { ATTACK_STATES } from '../actionRules';
import type { Combo } from '../combo/Combo';
import type { Duo } from '../duo/Duo';
import { HoldState } from '../duo/HoldState';
import { DOUBLE, LAUNCH } from '../icons';
import { LaunchF } from '../launch/LaunchF';
import { punchSection, type PunchTuning } from '../tuning';
import { DoublePunch } from './DoublePunch';

const OFF: Readonly<AbilityStatus> = { label: '—', active: false, cooldown: 0 };

export class Special implements AbilityModule {
  readonly id = 'fnj.special';
  /** The Suit's changes use it too. */
  readonly hold = new HoldState();
  readonly launch = new LaunchF();
  private readonly punch = new DoublePunch(this.hold);
  private readonly cooldown = new Cooldown();
  private tuning!: PunchTuning;
  private jLeads = false;
  private readonly state: AbilityStatus = { label: 'Aww Yeah', icon: DOUBLE, active: false, cooldown: 0 };
  private readonly fire: AbilityStatus = { label: 'Fire!', icon: LAUNCH, active: false, cooldown: 0 };

  init(ctx: AbilityContext): void {
    this.tuning = ctx.tuning.register(punchSection, { owner: ctx.def.id });
    ctx.motor.registerState(this.hold);
    this.launch.init(ctx);
  }

  /** The two stand side by side, facing the same way. */
  get parallel(): boolean { return this.punch.busy; }

  fixedUpdate(ctx: AbilityContext, button: Readonly<ButtonState>, dt: number): void {
    const { cooldown, launch, punch, state, tuning } = this;
    const duo = ctx.module<Duo>('fnj.duo')!;
    cooldown.tick(dt);
    const free = !punch.busy && ctx.gate.allows('special') &&
      ATTACK_STATES.includes(ctx.motor.snapshot.stateId) && !ctx.module<Combo>('fnj.combo')?.serving;
    if (button.pressed && !duo.jLeads && cooldown.ready && free && !launch.busy) punch.begin(ctx, tuning);
    if (punch.update(ctx, tuning, dt)) cooldown.start(tuning.cooldown);
    launch.update(ctx, duo, button, free, dt);
    this.jLeads = duo.jLeads;
    const j = duo.jLeads || launch.busy;
    state.active = punch.busy || launch.busy;
    state.cooldown = (j ? launch.cooldown : cooldown).share;
    state.icon = j ? LAUNCH : DOUBLE;
    state.label = !j ? 'Aww Yeah' : launch.loading ? 'Cancel' : launch.busy ? '—' : 'Launch F';
  }

  status(): AbilityStatus { return this.state; }

  /** Loading, LMB fires and RMB lets him down. In flight only 1 does anything, and F's sword under the parasol. */
  slotStatus(slot: AbilitySlot): Readonly<AbilityStatus> | null {
    const { launch } = this;
    if (!launch.busy || slot === 'd3' || (slot === 'd1' && launch.flying)) return null;
    if (slot === 'primary' && launch.drifting && !this.jLeads) return null;
    if (!launch.loading) return OFF;
    return slot === 'primary' ? this.fire : slot === 'secondary' ? this.state : OFF;
  }

  hint(action: HintAction): string | null {
    return action === 'slide' && this.launch.drifting ? 'Let go' : null;
  }

  statusTag(): string | null { return this.launch.busy ? 'LAUNCH' : null; }

  reset(): void {
    this.punch.reset();
    this.launch.reset();
    this.state.active = false;
  }

  dispose(): void {}
}
