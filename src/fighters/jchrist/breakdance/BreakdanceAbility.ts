// Hold 3: windmill on the floor, or a T-pose spin in the air, and fan pages (docs/characters/j-christ.md §7).
import { Vector3 } from 'three';
import type { ButtonState } from '../../../input/actions';
import { SIM_DT } from '../../../core/constants';
import type { AbilityContext, AbilityModule, AbilityStatus, PresentContext } from '../../types';
import { JCHRIST_ICONS } from '../icons';
import { BOOK_ID, type BookAbility } from '../book/BookAbility';
import type { WindmillHost } from '../propHost';
import { Cooldown } from '../../Cooldown';
import { PageSpray } from './spray';
import { BREAKDANCE_STATE, BreakdanceState } from './BreakdanceState';
import { breakdanceSection, type BreakdanceTuning } from './tuning';

export const BREAKDANCE_ID = 'jchrist.breakdance';
/** The gate entry for the whole windmill. */
export const BREAKDANCE_ACTION = 'breakdance';
/** Movement states it may start from: the floor, a slide, or falling. Not a roll or the sword's states. */
const START_FROM = ['ground', 'slide', 'air'];

const _feet = new Vector3();

export class BreakdanceAbility implements AbilityModule {
  readonly id = BREAKDANCE_ID;
  readonly icon = JCHRIST_ICONS.breakdance;
  private tuning!: BreakdanceTuning;
  private state!: BreakdanceState;
  private spray!: PageSpray;
  private readonly cooldown = new Cooldown();
  private wasIn = false;
  private previousAngle = 0;
  private readonly shown: AbilityStatus = { label: 'Breakdance', cooldown: 0, active: false, hold: true };

  init(ctx: AbilityContext): void {
    const t = ctx.tuning.register(breakdanceSection, { owner: ctx.def.id });
    this.tuning = t;
    this.state = new BreakdanceState(t);
    this.spray = new PageSpray(t);
    ctx.motor.registerState(this.state);
  }

  fixedUpdate(ctx: AbilityContext, button: Readonly<ButtonState>, dt: number): void {
    this.cooldown.tick(dt);
    const snap = ctx.motor.snapshot;
    const inState = snap.stateId === BREAKDANCE_STATE;

    if (this.wasIn && !inState) this.finish(ctx);
    // A request that never took (the state refused) must not leave the gate held.
    if (!inState && ctx.gate.isRunning(BREAKDANCE_ACTION)) ctx.gate.end(BREAKDANCE_ACTION);

    if (inState) this.spin(ctx, button, dt);
    else if (button.held && this.canStart(ctx)) {
      ctx.gate.begin(BREAKDANCE_ACTION);
      ctx.motor.requestState(BREAKDANCE_STATE);
      this.spray.begin();
      this.previousAngle = 0;
      ctx.events.emit('ability:used', { ability: BREAKDANCE_ID });
    }
    this.wasIn = inState;
    this.shown.cooldown = this.cooldown.share;
    this.shown.active = inState;
  }

  status(): Readonly<AbilityStatus> {
    return this.shown;
  }

  statusTag(): string | null {
    return this.shown.active ? (this.state.phase === 'air' ? 'AIR SPIN' : 'WINDMILL') : null;
  }

  reset(): void {
    this.wasIn = false;
    this.spray.reset();
  }

  /** Hands the presenter the sim's one running angle, so the body turns where the pages go. */
  present({ presenter, alpha }: PresentContext): void {
    if (!this.state || !this.shown.active) return;
    const host = presenter as Partial<WindmillHost>;
    host.setWindmillAngle?.(this.state.angle - (1 - alpha) * this.state.rate * SIM_DT);
  }

  dispose(): void {}

  /** Waits, every tick 3 is held, until all of these are true. */
  private canStart(ctx: AbilityContext): boolean {
    const { stateId, grounded } = ctx.motor.snapshot;
    if (!START_FROM.includes(stateId)) return false;
    // On the ground it needs the floor under him; in the air, anywhere.
    if (stateId !== 'air' && !grounded) return false;
    return this.cooldown.ready && ctx.gate.allows(BREAKDANCE_ACTION);
  }

  private spin(ctx: AbilityContext, button: Readonly<ButtonState>, dt: number): void {
    const t = this.tuning;
    const snap = ctx.motor.snapshot;
    const out = this.state.phase !== 'spin' && this.state.phase !== 'air';
    const tooLong = t.breakdanceMaxTime > 0 && snap.timeInState >= t.breakdanceMaxTime;
    if (!out && (!button.held || tooLong)) this.state.release();
    const spraying = (this.state.phase === 'spin' || this.state.phase === 'air') && button.held && !tooLong;
    const angle = this.state.angle;
    if (spraying) {
      const book = ctx.module<BookAbility>(BOOK_ID);
      _feet.copy(snap.position);
      this.spray.tick(ctx, dt, {
        facingYaw: snap.facingYaw, feet: _feet, angle, previousAngle: this.previousAngle,
        airborne: this.state.phase === 'air',
      }, book?.away ? book.entity : null);
    }
    this.previousAngle = angle;
  }

  private finish(ctx: AbilityContext): void {
    ctx.gate.end(BREAKDANCE_ACTION);
    this.cooldown.start(this.tuning.breakdanceCooldown);
  }
}
