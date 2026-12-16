import type { AbilityContext, AbilityModule, AbilityStatus } from '../../types';
import { ELEMENT_TINT, selection } from '../ElementSelection';
import { AVATAR_ICONS } from '../icons';

const STANCES = {
  air: { label: 'Tailwind', icon: AVATAR_ICONS.tailwind },
  water: { label: 'Tide Ring', icon: AVATAR_ICONS.tide },
  earth: { label: 'Stone Armour', icon: AVATAR_ICONS.armour },
  fire: { label: 'Fire Halo', icon: AVATAR_ICONS.halo },
};

/** 3: the element stance. A placeholder that only names it. */
export class StanceAbility implements AbilityModule {
  readonly id = '4v4t4r.stance';
  private readonly shown: AbilityStatus = { label: '', cooldown: 0, active: false };
  private context!: AbilityContext;

  init(ctx: AbilityContext): void { this.context = ctx; }
  fixedUpdate(): void {}

  status(): Readonly<AbilityStatus> {
    const { element } = selection(this.context);
    this.shown.label = STANCES[element].label;
    this.shown.icon = STANCES[element].icon;
    this.shown.tint = ELEMENT_TINT[element];
    return this.shown;
  }

  dispose(): void {}
}
