import type { AbilityModule } from '../types';

/** Passive: every combatant is outlined through scenery, always. */
export class SoulSight implements AbilityModule {
  readonly id = '4v4t4r.sight';

  init(): void {}
  fixedUpdate(): void {}
  revealsCombatants(): boolean { return true; }
  dispose(): void {}
}
