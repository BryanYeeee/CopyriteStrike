import { AVATAR_ICONS } from './icons';
import type { ButtonState } from '../../input/actions';
import type { AbilityContext, AbilityModule, AbilityStatus } from '../types';
import { ELEMENT_TINT, selection } from './ElementSelection';
import { GLIDE_ID, GlideState } from './GlideState';
import { techniqueSection, type TechniqueTuning } from './tuning';

export const TECHNIQUE_ID = '4v4t4r.technique';

export class TechniqueAbility implements AbilityModule {
  readonly id = TECHNIQUE_ID;
  tuning!: TechniqueTuning;
  private readonly shown: AbilityStatus = { label: 'Glide', active: false, cooldown: 0 };

  init(ctx: AbilityContext): void {
    this.tuning = ctx.tuning.register(techniqueSection, { owner: ctx.def.id });
    ctx.motor.registerState(new GlideState(this.tuning));
  }

  fixedUpdate(ctx: AbilityContext, button: Readonly<ButtonState>): void {
    const selected = selection(ctx);
    const gliding = ctx.motor.snapshot.stateId === GLIDE_ID;
    const labels = { air: 'Glide', fire: 'Lightning', water: 'Blood Control', earth: 'Metal' };
    const variant = { fire: 'lightning', water: 'blood', earth: 'metal' } as const;
    this.shown.label = labels[selected.element];
    this.shown.icon = AVATAR_ICONS[selected.element === 'air' ? 'glide' : variant[selected.element]];
    this.shown.tint = ELEMENT_TINT[selected.element];
    if (gliding && (selected.element !== 'air' || button.pressed)) ctx.motor.requestState('air', { powered: true });
    if (button.pressed && selected.element === 'air' && !gliding && !ctx.motor.snapshot.grounded) {
      ctx.motor.requestState(GLIDE_ID);
    }
    if (button.pressed && selected.element !== 'air') {
      selected.toggle(variant[selected.element]);
      if (selected.element === 'fire' || selected.element === 'water') {
        ctx.events.emit('ability:used', { ability: this.id, variant: selected.variant });
      }
    }
    this.shown.active = selected.element === 'air' ? gliding : selected.variant !== 'base';
  }

  status(): Readonly<AbilityStatus> { return this.shown; }
  dispose(): void {}
}
