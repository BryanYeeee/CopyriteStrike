// The directional dodge passive (docs/characters/m-man.md §6.5). Inert until T108; with the core
// rolls off, the dodge press stays buffered for it.
import type { AbilityModule } from '../../types';

export class Dodge implements AbilityModule {
  readonly id = 'mman.dodge';

  init(): void {}
  fixedUpdate(): void {}
  dispose(): void {}
}
