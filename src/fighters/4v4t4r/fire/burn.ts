import type { AbilityContext } from '../../types';
import type { FireTuning } from './tuning';

/** Every fire hit burns; the same source refreshes it. */
export function applyBurn(ctx: AbilityContext, t: FireTuning, target: string): void {
  ctx.combat.applyEffect(target, ctx.self.id, {
    kind: 'burn', magnitude: t.burnDamage, duration: t.burnDuration, interval: t.burnInterval,
  });
}
