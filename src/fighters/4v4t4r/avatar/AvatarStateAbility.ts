import type { AbilityModule, AbilityStatus } from '../../types';
import { AVATAR_ICONS } from '../icons';

/** 4: Avatar State. A placeholder that only names it. */
export class AvatarStateAbility implements AbilityModule {
  readonly id = '4v4t4r.avatar';
  readonly icon = AVATAR_ICONS.avatar;
  private readonly shown: AbilityStatus = { label: 'Avatar State', cooldown: 0, active: false };

  init(): void {}
  fixedUpdate(): void {}
  status(): Readonly<AbilityStatus> { return this.shown; }
  dispose(): void {}
}
