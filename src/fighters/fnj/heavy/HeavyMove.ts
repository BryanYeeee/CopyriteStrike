// RMB: the active pair's heavy move. Night: haste. Demon: Blood Cleave. The rest come from T132 on.
import type { ButtonState } from '../../../input/actions';
import type { AbilityContext, AbilityModule, AbilityStatus } from '../../types';
import { ATTACK_STATES } from '../actionRules';
import type { Arsenal } from '../arsenal/Arsenal';
import type { Duo } from '../duo/Duo';
import { CLEAVER, HAMMER, SABRE } from '../icons';
import { demonSection, grassSection, nightSection, type DemonTuning, type GrassTuning, type NightTuning } from '../tuning';
import { Cleave } from './Cleave';
import { Haste } from './Haste';

export class HeavyMove implements AbilityModule {
  readonly id = 'fnj.heavy';
  /** Each sword's values, for the combo and J's big attacks too. */
  grass!: GrassTuning;
  night!: NightTuning;
  demon!: DemonTuning;
  private ctx!: AbilityContext;
  private readonly haste = new Haste();
  private readonly cleave = new Cleave();
  private readonly state: AbilityStatus = { label: '—', icon: HAMMER, active: false, cooldown: 0 };

  init(ctx: AbilityContext): void {
    this.ctx = ctx;
    this.grass = ctx.tuning.register(grassSection, { owner: ctx.def.id });
    this.night = ctx.tuning.register(nightSection, { owner: ctx.def.id });
    this.demon = ctx.tuning.register(demonSection, { owner: ctx.def.id });
  }

  /** F's hands are busy: the combo and both swaps wait. */
  get busy(): boolean { return this.haste.casting || this.cleave.busy; }

  /** Multiplies the beat, whoever leads and whatever the sword. */
  get attackRate(): number { return this.haste.left > 0 ? this.night.hasteRate : 1; }

  fixedUpdate(ctx: AbilityContext, button: Readonly<ButtonState>, dt: number): void {
    const { haste, cleave, night, demon, state } = this;
    const ready = ATTACK_STATES.includes(ctx.motor.snapshot.stateId);
    if (!ready) {
      haste.drop(ctx);
      cleave.drop(ctx);
    }
    haste.update(ctx, night, dt);
    cleave.update(ctx, demon, button.held, this.attackRate, dt * this.attackRate);
    const pair = ctx.module<Duo>('fnj.duo')!.jLeads ? null : ctx.module<Arsenal>('fnj.arsenal')!.pair.id;
    const canHaste = pair === 'night', canCleave = pair === 'demon';
    if (button.pressed && ready && !this.busy && ctx.gate.allows('heavy')) {
      if (canHaste) haste.begin(ctx, night);
      else if (canCleave) cleave.begin(ctx, demon, this.attackRate);
    }
    state.label = canHaste ? 'Haste' : canCleave ? 'Cleave' : '—';
    state.icon = canHaste ? SABRE : canCleave ? CLEAVER : HAMMER;
    state.active = canHaste ? haste.casting || haste.left > 0 : canCleave && cleave.busy;
    state.progress = canHaste && haste.left > 0 ? Math.min(1, haste.left / night.hasteTime) : cleave.power || undefined;
  }

  statusTag(): string | null { return this.haste.left > 0 ? 'HASTE' : null; }
  status(): AbilityStatus { return this.state; }

  reset(): void {
    this.haste.reset(this.ctx);
    this.cleave.reset();
    this.state.active = false;
    this.state.progress = undefined;
  }

  dispose(): void {}
}
