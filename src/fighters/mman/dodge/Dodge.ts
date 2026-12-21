// The Shift tap (docs/characters/m-man.md §6.5). With the core rolls off, the press is his.
import type { AbilityContext, AbilityModule, HintAction } from '../../types';
import { FLIGHT } from '../flight';
import { dodgeDirection } from './direction';
import { DODGE, dodgeSection, DodgeState } from './DodgeState';

const FROM: readonly string[] = ['ground', 'air', 'slide', FLIGHT];

export class Dodge implements AbilityModule {
  readonly id = DODGE;
  private state!: DodgeState;

  init(ctx: AbilityContext): void {
    this.state = new DodgeState(ctx.tuning.register(dodgeSection, { owner: ctx.def.id }));
    ctx.motor.registerState(this.state);
  }

  fixedUpdate(ctx: AbilityContext, _button: unknown, dt: number): void {
    const { cooldown } = this.state;
    cooldown.tick(dt);
    if (!FROM.includes(ctx.motor.snapshot.stateId) || !ctx.gate.allows('dodge')) return;
    // A press just before the cooldown ends stays buffered.
    if (!cooldown.ready) return;
    if (!ctx.intents.consume('dodge', ctx.movement.input.actionBufferTime)) return;
    const { wishDir, wishMag, cameraForward, moveKeys } = ctx.intents;
    const yaw = Math.atan2(-cameraForward.x, -cameraForward.z);
    ctx.motor.requestState(DODGE, dodgeDirection(wishDir.x, wishDir.z, wishMag, yaw, moveKeys));
  }

  hint(action: HintAction): string | null { return action === 'sprintDodge' ? 'Dodge' : null; }
  reset(): void { this.state.cooldown.start(0); }
  dispose(): void {}
}
