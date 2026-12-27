// RMB: the active pair's heavy move. Grass: snare. Night: haste. Demon: Blood Cleave. J's come with T134.
import type { Combatant } from '../../../combat/types';
import type { ButtonState } from '../../../input/actions';
import type { AbilityContext, AbilityModule, AbilityStatus } from '../../types';
import { ATTACK_STATES } from '../actionRules';
import type { Arsenal } from '../arsenal/Arsenal';
import type { Duo } from '../duo/Duo';
import { CLEAVER, HAMMER, SABRE, WHIP } from '../icons';
import { demonSection, grassSection, nightSection, type DemonTuning, type GrassTuning, type NightTuning } from '../tuning';
import { Cleave } from './Cleave';
import { Haste } from './Haste';
import { Snare } from './Snare';

export class HeavyMove implements AbilityModule {
  readonly id = 'fnj.heavy';
  /** Each sword's values, for the combo and J's big attacks too. */
  grass!: GrassTuning;
  night!: NightTuning;
  demon!: DemonTuning;
  private ctx!: AbilityContext;
  private readonly haste = new Haste();
  private readonly cleave = new Cleave();
  private readonly snare = new Snare();
  private readonly state: AbilityStatus = { label: '—', icon: HAMMER, active: false, cooldown: 0 };

  init(ctx: AbilityContext): void {
    this.ctx = ctx;
    this.grass = ctx.tuning.register(grassSection, { owner: ctx.def.id });
    this.night = ctx.tuning.register(nightSection, { owner: ctx.def.id });
    this.demon = ctx.tuning.register(demonSection, { owner: ctx.def.id });
  }

  /** F's hands are busy: the combo and both swaps wait. */
  get busy(): boolean { return this.haste.casting || this.cleave.busy || this.snare.busy; }

  /** Whoever F has on the floor: J may still attack. */
  get pinned(): Combatant | null { return this.snare.pinned; }

  /** Multiplies the beat, whoever leads and whatever the sword. */
  get attackRate(): number { return this.haste.left > 0 ? this.night.hasteRate : 1; }

  fixedUpdate(ctx: AbilityContext, button: Readonly<ButtonState>, dt: number): void {
    const { haste, cleave, snare, grass, night, demon, state } = this;
    const duo = ctx.module<Duo>('fnj.duo')!;
    const ready = ATTACK_STATES.includes(ctx.motor.snapshot.stateId);
    if (!ready) {
      haste.drop(ctx);
      cleave.drop(ctx);
      snare.drop(ctx);
    }
    haste.update(ctx, night, dt);
    cleave.update(ctx, demon, button.held, this.attackRate, dt * this.attackRate);
    snare.update(ctx, duo, grass, button.held, this.attackRate, dt * this.attackRate);
    const pair = duo.jLeads ? null : ctx.module<Arsenal>('fnj.arsenal')!.pair.id;
    const canSnare = pair === 'grass', canHaste = pair === 'night', canCleave = pair === 'demon';
    if (button.pressed && ready && !this.busy && ctx.gate.allows('heavy')) {
      if (canSnare) snare.begin(ctx, grass, this.attackRate);
      else if (canHaste) haste.begin(ctx, night);
      else if (canCleave) cleave.begin(ctx, demon, this.attackRate);
    }
    state.label = canSnare ? 'Snare' : canHaste ? 'Haste' : canCleave ? 'Cleave' : '—';
    state.icon = canSnare ? WHIP : canHaste ? SABRE : canCleave ? CLEAVER : HAMMER;
    state.active = canHaste ? haste.casting || haste.left > 0 : canCleave ? cleave.busy : snare.busy;
    state.progress = canHaste && haste.left > 0 ? Math.min(1, haste.left / night.hasteTime) : cleave.power || undefined;
  }

  statusTag(): string | null { return this.haste.left > 0 ? 'HASTE' : null; }
  status(): AbilityStatus { return this.state; }

  reset(): void {
    this.haste.reset(this.ctx);
    this.cleave.reset();
    this.snare.reset(this.ctx);
    this.state.active = false;
    this.state.progress = undefined;
  }

  dispose(): void {}
}
