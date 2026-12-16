import type { ButtonState } from '../../../input/actions';
import type { AbilityContext, AbilityStatus } from '../../types';
import type { ElementMove } from '../elementMove';
import { ELEMENT_TINT } from '../ElementSelection';
import { AVATAR_ICONS } from '../icons';
import type { GesturePhase } from '../PressGesture';
import { waterField } from './WaterField';

/** Water's RMB: freeze whatever is water, or else thaw whatever is ice. */
export class FreezeMove implements ElementMove {
  private readonly shown: AbilityStatus = {
    label: 'Freeze', cooldown: 0, active: false, icon: AVATAR_ICONS.water, tint: ELEMENT_TINT.water,
  };

  update(ctx: AbilityContext, _phase: GesturePhase, button: Readonly<ButtonState>): void {
    const field = waterField(ctx);
    let water = false;
    let ice = false;
    for (const wave of field.waves.all) {
      if (wave.state === 'moving' || wave.state === 'standing') water = true;
      if (wave.state === 'ice') ice = true;
    }
    this.shown.label = !water && ice ? 'Thaw' : 'Freeze';
    if (!button.pressed || !ctx.gate.allows('secondary')) return;
    const variant = field.freeze(ctx) ? 'freeze' : field.thaw() ? 'thaw' : null;
    if (variant) ctx.events.emit('ability:used', { ability: '4v4t4r.secondary', variant });
  }

  status(): Readonly<AbilityStatus> { return this.shown; }
}
