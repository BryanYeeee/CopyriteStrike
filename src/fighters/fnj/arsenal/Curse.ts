// The night sword's curse: each hit adds a stack and starts the clock again (§9.2).
import type { Combatant } from '../../../combat/types';
import type { AbilityContext, AbilityModule } from '../../types';
import type { HeavyMove } from '../heavy/HeavyMove';
import { CurseView } from '../view/CurseView';

export class Curse implements AbilityModule {
  readonly id = 'fnj.curse';
  private readonly view = new CurseView();
  readonly visual = this.view.mesh;
  private ctx!: AbilityContext;

  init(ctx: AbilityContext): void { this.ctx = ctx; }

  add(ctx: AbilityContext, target: Combatant): void {
    const t = ctx.module<HeavyMove>('fnj.heavy')!.night;
    ctx.combat.applyEffect(target.id, ctx.self.id, {
      kind: 'curse', magnitude: Math.min(t.curseMax, ctx.combat.effectsFor(target.id).curse + 1),
      duration: t.curseTime, interval: t.curseInterval,
    });
  }

  fixedUpdate(): void {}

  present(_ctx: unknown, frameDt: number): void {
    this.view.update(this.ctx.combat, frameDt);
  }

  dispose(): void { this.view.dispose(); }
}
