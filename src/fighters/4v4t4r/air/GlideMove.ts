import { selection } from '../ElementSelection';
import type { ButtonState } from '../../../input/actions';
import type { AbilityContext, AbilityStatus } from '../../types';
import type { ElementMove } from '../elementMove';
import { ELEMENT_TINT } from '../ElementSelection';
import { AVATAR_ICONS } from '../icons';
import type { GesturePhase } from '../../PressGesture';
import { GLIDE_ID, GlideState } from './GlideState';
import type { AirTuning } from './tuning';

/** 2 in Air: opens the glider in the air, and folds it again. */
export class GlideMove implements ElementMove {
  private readonly shown: AbilityStatus = {
    label: 'Glide', cooldown: 0, active: false, icon: AVATAR_ICONS.glide, tint: ELEMENT_TINT.air,
  };

  constructor(ctx: AbilityContext, tuning: AirTuning) {
    ctx.motor.registerState(new GlideState(tuning, () => selection(ctx).flight));
  }

  update(ctx: AbilityContext, _phase: GesturePhase, button: Readonly<ButtonState>): void {
    const gliding = ctx.motor.snapshot.stateId === GLIDE_ID;
    if (button.pressed) {
      if (gliding) this.fold(ctx);
      else if (!ctx.motor.snapshot.grounded) ctx.motor.requestState(GLIDE_ID);
    }
    this.shown.active = gliding;
  }

  cancel(ctx: AbilityContext): void {
    if (ctx.motor.snapshot.stateId === GLIDE_ID) this.fold(ctx);
    this.shown.active = false;
  }

  reset(): void { this.shown.active = false; }

  status(): Readonly<AbilityStatus> { return this.shown; }

  private fold(ctx: AbilityContext): void {
    ctx.motor.requestState('air', { powered: true });
  }
}
