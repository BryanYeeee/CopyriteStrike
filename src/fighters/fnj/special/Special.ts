// 3: the double punch (F) or launching F (J). Built from T136 on.
import type { AbilityModule, AbilityStatus } from '../../types';
import { DOUBLE } from '../icons';

export class Special implements AbilityModule {
  readonly id = 'fnj.special';
  private readonly state: AbilityStatus = { label: '—', icon: DOUBLE, active: false, cooldown: 0 };

  init(): void {}
  fixedUpdate(): void {}
  status(): AbilityStatus { return this.state; }
  dispose(): void {}
}
