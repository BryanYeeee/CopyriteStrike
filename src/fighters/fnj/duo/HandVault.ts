// Turns the shared air jump into a launch off the partner's hand.
import type { AbilityContext, AbilityModule } from '../../types';
import { vaultSection } from '../tuning';
import { VAULT, VaultState } from './VaultState';

export class HandVault implements AbilityModule {
  readonly id = 'fnj.handVault';
  private pending = false;
  private offJump!: () => void;

  init(ctx: AbilityContext): void {
    const tuning = ctx.tuning.register(vaultSection, { owner: ctx.def.id });
    ctx.motor.registerState(new VaultState(tuning));
    this.offJump = ctx.events.on('movement:airJumped', () => { this.pending = true; });
  }

  fixedUpdate(ctx: AbilityContext): void {
    if (!this.pending) return;
    this.pending = false;
    if (ctx.motor.snapshot.stateId === 'air') ctx.motor.requestState(VAULT);
  }

  reset(): void { this.pending = false; }
  dispose(): void { this.offJump(); }
}
