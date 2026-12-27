// 4: the Suit (F) or the wild form (J). Built from T137 on.
import type { AbilityModule, AbilityStatus } from '../../types';
import { SUIT } from '../icons';

export class Forms implements AbilityModule {
  readonly id = 'fnj.forms';
  private readonly state: AbilityStatus = { label: '—', icon: SUIT, active: false, cooldown: 0 };

  init(): void {}
  fixedUpdate(): void {}
  status(): AbilityStatus { return this.state; }
  dispose(): void {}
}
