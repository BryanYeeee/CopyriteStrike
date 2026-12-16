import { STANCE_ID, type StanceAbility } from '../stance/StanceAbility';
import { selection } from '../ElementSelection';
import type { ButtonState } from '../../../input/actions';
import type { AbilityContext, AbilityStatus } from '../../types';
import type { ElementMove } from '../elementMove';
import { ELEMENT_TINT } from '../ElementSelection';
import { AVATAR_ICONS } from '../icons';
import type { GesturePhase } from '../PressGesture';
import { waterField } from './WaterField';

/** Water's RMB: freeze whatever is water, or else thaw whatever is ice. */
export class FreezeMove implements ElementMove {
  private hand: 'L' | 'R' = 'R';
  private readonly shown: AbilityStatus = {
    label: 'Freeze', cooldown: 0, active: false, icon: AVATAR_ICONS.water, tint: ELEMENT_TINT.water,
  };

  update(ctx: AbilityContext, _phase: GesturePhase, button: Readonly<ButtonState>): void {
    // With the tide ring up there is no freeze, only the ice storm.
    if (selection(ctx).stance === 'water') {
      const tide = ctx.module<StanceAbility>(STANCE_ID)!.tide;
      this.shown.label = 'Ice Storm';
      this.shown.cooldown = tide.stormShare;
      if ((button.pressed || button.held) && ctx.gate.allows('secondary') && tide.storm(ctx)) {
        this.hand = this.hand === 'L' ? 'R' : 'L';
        ctx.events.emit('ability:used', { ability: '4v4t4r.secondary', variant: 'punch', hand: this.hand });
      }
      return;
    }
    this.shown.cooldown = 0;
    // The halo boils off any frost.
    if (selection(ctx).stance === 'fire') {
      this.shown.label = 'Melted';
      return;
    }
    const field = waterField(ctx);
        let ice = false;
    for (const wave of field.waves.all) {
      if (wave.state === 'ice') ice = true;
    }
    this.shown.label = ice ? 'Thaw' : 'Freeze';
    if (!button.pressed || !ctx.gate.allows('secondary')) return;
    const variant = field.thaw() ? 'thaw' : field.freeze(ctx) ? 'freeze' : null;
    if (variant) ctx.events.emit('ability:used', { ability: '4v4t4r.secondary', variant });
  }

  status(): Readonly<AbilityStatus> { return this.shown; }
}
