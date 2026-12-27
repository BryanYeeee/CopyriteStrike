// RMB: the active pair's heavy move. Night's haste is in; the others come from T130 on.
import type { ButtonState } from '../../../input/actions';
import type { AbilityContext, AbilityModule, AbilityStatus } from '../../types';
import { ATTACK_STATES } from '../actionRules';
import type { Arsenal } from '../arsenal/Arsenal';
import type { Duo } from '../duo/Duo';
import { HAMMER, SABRE } from '../icons';
import { nightSection, type NightTuning } from '../tuning';
import { Haste } from './Haste';

export class HeavyMove implements AbilityModule {
  readonly id = 'fnj.heavy';
  /** The night sword's values, for its combo and curse too. */
  night!: NightTuning;
  private ctx!: AbilityContext;
  private readonly haste = new Haste();
  private readonly state: AbilityStatus = { label: '—', icon: HAMMER, active: false, cooldown: 0 };

  init(ctx: AbilityContext): void {
    this.ctx = ctx;
    this.night = ctx.tuning.register(nightSection, { owner: ctx.def.id });
  }

  /** The hands are busy until it takes effect. */
  get casting(): boolean { return this.haste.casting; }

  /** Multiplies the beat, whoever leads and whatever the sword. */
  get attackRate(): number { return this.haste.left > 0 ? this.night.hasteRate : 1; }

  fixedUpdate(ctx: AbilityContext, button: Readonly<ButtonState>, dt: number): void {
    const { haste, night, state } = this;
    const ready = ATTACK_STATES.includes(ctx.motor.snapshot.stateId);
    if (!ready) haste.drop(ctx);
    haste.update(ctx, night, dt);
    const canHaste = !ctx.module<Duo>('fnj.duo')!.jLeads && ctx.module<Arsenal>('fnj.arsenal')!.pair.id === 'night';
    if (canHaste && button.pressed && ready && ctx.gate.allows('heavy')) haste.begin(ctx, night);
    state.label = canHaste ? 'Haste' : '—';
    state.icon = canHaste ? SABRE : HAMMER;
    state.active = canHaste && (haste.casting || haste.left > 0);
    state.progress = canHaste && haste.left > 0 ? Math.min(1, haste.left / night.hasteTime) : undefined;
  }

  statusTag(): string | null { return this.haste.left > 0 ? 'HASTE' : null; }
  status(): AbilityStatus { return this.state; }

  reset(): void {
    this.haste.reset(this.ctx);
    this.state.active = false;
    this.state.progress = undefined;
  }

  dispose(): void {}
}
