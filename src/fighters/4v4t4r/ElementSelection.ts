import { AVATAR_ICONS } from './icons';
import type { ButtonState } from '../../input/actions';
import type { AbilityContext, AbilityModule, AbilityStatus } from '../types';
import { createElementProfiles, ELEMENTS, type Element } from './movementProfiles';
import { elementMovementSection } from './tuning';

export type Variant = 'base' | 'lightning' | 'blood' | 'metal';
export const ELEMENT_ID = '4v4t4r.element';
export const ELEMENT_TINT = { air: '#ffbe63', fire: '#ff5145', water: '#55b9fa', earth: '#76ba69' };
export const title = (value: string): string => value.charAt(0).toUpperCase() + value.slice(1);

export class ElementSelection implements AbilityModule {
  readonly id = ELEMENT_ID;
  readonly inputWhileControlled = true;
  readonly icon = AVATAR_ICONS.cycle;
  private readonly theme = { key: 'avatar-air', accent: ELEMENT_TINT.air };
  element: Element = 'air';
  variant: Variant = 'base';
  revision = 0;
  private profiles!: ReturnType<typeof createElementProfiles>;
  private applied = false;
  private readonly shown: AbilityStatus = { label: 'Air', cooldown: 0, active: false };

  init(ctx: AbilityContext): void {
    this.profiles = createElementProfiles(ctx.movement, ctx.tuning.register(elementMovementSection, { owner: ctx.def.id }));
  }

  toggle(variant: Variant): void {
    this.variant = this.variant === variant ? 'base' : variant;
    this.theme.key = this.variant === 'metal' ? 'avatar-metal' : `avatar-${this.element}`;
    this.revision++;
  }

  fixedUpdate(ctx: AbilityContext, button: Readonly<ButtonState>): void {
    if (button.pressed) {
      this.element = ELEMENTS[(ELEMENTS.indexOf(this.element) + 1) % ELEMENTS.length]!;
      this.variant = 'base';
      this.revision++;
      this.applied = false;
    }
    if (!this.applied) {
      ctx.motor.useTuning(this.profiles[this.element]);
      this.applied = true;
      ctx.events.emit('ability:used', { ability: this.id, variant: this.element });
    }
    this.shown.label = title(this.element);
    this.shown.tint = ELEMENT_TINT[this.element];
    this.shown.icon = AVATAR_ICONS[this.element];
    this.theme.key = this.variant === 'metal' ? 'avatar-metal' : `avatar-${this.element}`;
    this.theme.accent = this.shown.tint;
  }

  hudTheme() { return this.theme; }

  status(): Readonly<AbilityStatus> { return this.shown; }

  reset(): void {
    this.element = 'air';
    this.variant = 'base';
    this.theme.key = 'avatar-air';
    this.theme.accent = ELEMENT_TINT.air;
    this.shown.label = 'Air';
    this.shown.icon = AVATAR_ICONS.air;
    this.shown.tint = ELEMENT_TINT.air;
    this.revision++;
    this.applied = false;
  }

  dispose(): void {}
}

export function selection(ctx: AbilityContext): ElementSelection {
  return ctx.module<ElementSelection>(ELEMENT_ID)!;
}
