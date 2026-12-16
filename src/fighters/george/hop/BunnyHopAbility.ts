// Holding Shift while moving turns the walk into the bunny-hop run (docs/characters/george-pig.md
// §4.2). A passive: it only asks for the state. Pig form only.
import type { ButtonState } from '../../../input/actions';
import type { AbilityContext, AbilityModule } from '../../types';
import { GEORGE_BODY_ID, type GeorgeBody } from '../GeorgeBody';
import { HOP_ABILITY, HOP_STATE, HopState } from './HopState';
import { hopSection } from './tuning';

export class BunnyHopAbility implements AbilityModule {
  readonly id = HOP_ABILITY;
  private state!: HopState;

  init(ctx: AbilityContext): void {
    const tuning = ctx.tuning.register(hopSection, { owner: ctx.def.id });
    this.state = new HopState(tuning);
    ctx.motor.registerState(this.state);
  }

  fixedUpdate(ctx: AbilityContext, _button: Readonly<ButtonState>, _dt: number): void {
    const snap = ctx.motor.snapshot;
    // `sprintConfirmed` is Shift held past the tap threshold, so a dodge tap never starts a hop.
    if (snap.stateId !== 'ground' || !snap.grounded || !snap.sprintConfirmed) return;
    if (ctx.intents.wishMag <= 0) return;
    if (ctx.module<GeorgeBody>(GEORGE_BODY_ID)?.form !== 'pig') return;
    ctx.motor.requestState(HOP_STATE);
  }

  dispose(): void {}
}
