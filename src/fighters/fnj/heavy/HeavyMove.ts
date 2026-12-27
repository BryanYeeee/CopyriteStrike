// RMB: the active pair's heavy move. F: snare, haste, Blood Cleave. J: ball, hammer, bat (`Shapes`).
import type { Combatant } from '../../../combat/types';
import type { ButtonState } from '../../../input/actions';
import type { AbilityContext, AbilityModule, AbilityStatus } from '../../types';
import { ATTACK_STATES } from '../actionRules';
import type { Arsenal } from '../arsenal/Arsenal';
import type { PairId } from '../arsenal/pairs';
import type { Combo } from '../combo/Combo';
import type { Duo } from '../duo/Duo';
import { HEAVIES } from '../hud';
import { BALL, BAT, CLEAVER, HAMMER, SABRE, WHIP } from '../icons';
import {
  demonSection, flurrySection, grassSection, nightSection,
  type DemonTuning, type FlurryTuning, type GrassTuning, type NightTuning,
} from '../tuning';
import { Cleave } from './Cleave';
import { Haste } from './Haste';
import { Shapes } from './Shapes';
import { Snare } from './Snare';

const F_ICONS = { grass: WHIP, night: SABRE, demon: CLEAVER } as const;
const J_ICONS = { grass: BALL, night: HAMMER, demon: BAT } as const;

export class HeavyMove implements AbilityModule {
  readonly id = 'fnj.heavy';
  /** Each sword's values, for the combo and the big attacks too. */
  grass!: GrassTuning;
  night!: NightTuning;
  demon!: DemonTuning;
  flurry!: FlurryTuning;
  /** Swings F owes J's last blow; the combo takes them. */
  answers = 0;
  private ctx!: AbilityContext;
  private pair: PairId = 'grass';
  /** RMB pressed while F was setting someone up. */
  private queued = false;
  private jLeads = false;
  private readonly haste = new Haste();
  private readonly cleave = new Cleave();
  private readonly snare = new Snare();
  private readonly shapes = new Shapes();
  private readonly state: AbilityStatus = { label: '—', icon: HAMMER, active: false, cooldown: 0 };

  init(ctx: AbilityContext): void {
    this.ctx = ctx;
    this.grass = ctx.tuning.register(grassSection, { owner: ctx.def.id });
    this.night = ctx.tuning.register(nightSection, { owner: ctx.def.id });
    this.demon = ctx.tuning.register(demonSection, { owner: ctx.def.id });
    this.flurry = ctx.tuning.register(flurrySection, { owner: ctx.def.id });
  }

  /** The leader's hands are busy: the combo waits. */
  get busy(): boolean { return this.haste.casting || this.cleave.busy || this.snare.busy || this.shapes.busy; }
  /** 1 waits. F snaring by himself doesn't need the player to stay J. */
  get holdsLead(): boolean { return this.busy && !this.snare.alone; }
  /** 2 waits. */
  get holdsPair(): boolean { return this.haste.casting || this.cleave.busy || this.snare.busy || this.shapes.pending; }

  /** J is using his shape by hand. */
  get byHand(): boolean { return this.shapes.busy; }
  get struck(): Combatant | null { return this.shapes.struck; }

  /** Whoever F has on the floor: J may still attack. */
  get pinned(): Combatant | null { return this.snare.pinned; }

  /** J has just hit someone, and 2 sends F after them. */
  get chase(): boolean { return this.jLeads && this.shapes.chasing; }

  get hasted(): boolean { return this.haste.left > 0; }

  /** Multiplies the beat, whoever leads and whatever the sword. */
  get attackRate(): number { return this.haste.left > 0 ? this.night.hasteRate : 1; }

  /** F's big attack: haste, without stopping J. */
  hasten(ctx: AbilityContext): void { this.haste.start(ctx, this.night); }

  fixedUpdate(ctx: AbilityContext, button: Readonly<ButtonState>, dt: number): void {
    const { haste, cleave, snare, shapes, state } = this;
    const duo = ctx.module<Duo>('fnj.duo')!;
    const combo = ctx.module<Combo>('fnj.combo');
    const { jLeads } = duo;
    const rate = this.attackRate;
    const ready = ATTACK_STATES.includes(ctx.motor.snapshot.stateId);
    if (!ready) {
      haste.drop(ctx);
      cleave.drop(ctx);
      shapes.drop(ctx);
      this.queued = false;
      this.answers = 0;
    }
    haste.update(ctx, this.night, dt);
    cleave.update(ctx, this.demon, button.held, rate, dt * rate);
    snare.update(ctx, duo, this.grass, button.held, ready, rate, dt * rate);
    const answers = shapes.update(ctx, this, button.held, dt);
    if (answers) this.answers = answers;
    const pair = ctx.module<Arsenal>('fnj.arsenal')!.pair.id;
    if (pair !== this.pair) {
      this.pair = pair;
      // Bat into grass: F whips them out of the air. Hammer into demon: he cuts them where they lie.
      const chased = jLeads && !snare.busy ? shapes.follow(ctx, pair) : null;
      if (chased && pair === 'grass') snare.snatch(ctx, duo, this.grass, this.flurry, chased, rate);
      else if (chased) {
        this.answers = 1;
        combo?.freed();
      }
    }
    if (button.pressed) this.queued = true;
    if (!jLeads || !combo?.serving) {
      if (this.queued && ready && !this.busy && ctx.gate.allows('heavy')) this.begin(ctx, duo, rate);
      this.queued = false;
    }
    this.jLeads = jLeads;
    const held = snare.pinned || cleave.power || shapes.power;
    state.label = HEAVIES[jLeads ? 'j' : 'f'][pair][held ? 1 : 0];
    state.icon = (jLeads ? J_ICONS : F_ICONS)[pair];
    state.active = this.busy || (pair === 'night' && !jLeads && haste.left > 0);
    state.progress = pair === 'night' && haste.left > 0 ? Math.min(1, haste.left / this.night.hasteTime)
      : cleave.power || shapes.power || undefined;
  }

  private begin(ctx: AbilityContext, duo: Duo, rate: number): void {
    if (duo.jLeads) this.shapes.begin(ctx, duo, this, this.pair);
    else if (this.pair === 'grass') this.snare.begin(ctx, duo, this.grass, rate);
    else if (this.pair === 'night') this.haste.begin(ctx, this.night);
    else this.cleave.begin(ctx, this.demon, rate);
  }

  statusTag(): string | null { return this.haste.left > 0 ? 'HASTE' : null; }
  status(): AbilityStatus { return this.state; }

  reset(): void {
    this.haste.reset(this.ctx);
    this.cleave.reset();
    this.snare.reset(this.ctx);
    this.shapes.halt();
    this.pair = 'grass';
    this.queued = this.state.active = false;
    this.answers = 0;
    this.state.progress = undefined;
  }

  dispose(): void {}
}
