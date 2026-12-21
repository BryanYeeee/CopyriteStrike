// A slot that only names itself in the tray, until its task builds the move (phase-8-roadmap.md).
import type { AbilityModule, AbilityStatus } from '../types';

export class InertAbility implements AbilityModule {
  private readonly shown: AbilityStatus;

  constructor(readonly id: string, label: string) {
    this.shown = { label, cooldown: 0, active: false };
  }

  init(): void {}
  fixedUpdate(): void {}
  status(): Readonly<AbilityStatus> { return this.shown; }
  dispose(): void {}
}
