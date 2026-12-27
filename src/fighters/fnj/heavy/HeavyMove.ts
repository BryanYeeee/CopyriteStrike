// RMB: the active pair's heavy move. Built from T129 on.
import type { AbilityModule, AbilityStatus } from '../../types';
import { HAMMER } from '../icons';

export class HeavyMove implements AbilityModule {
  readonly id = 'fnj.heavy';
  private readonly state: AbilityStatus = { label: '—', icon: HAMMER, active: false, cooldown: 0 };

  init(): void {}
  fixedUpdate(): void {}
  status(): AbilityStatus { return this.state; }
  dispose(): void {}
}
