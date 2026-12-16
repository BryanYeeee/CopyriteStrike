import { Vector3 } from 'three';
import { areAllies } from '../../../combat/CombatWorld';
import { chestOf } from '../../../combat/hitTests';
import type { Cooldown } from '../../Cooldown';
import type { AbilityContext } from '../../types';
import { selection } from '../ElementSelection';
import { applyBurn } from './burn';
import { DIVE_ID, DiveState } from './DiveState';
import { FireRing } from './FireRing';
import type { FireTuning } from './tuning';

const up = new Vector3(0, 1, 0);
const chest = new Vector3();

/** The airborne RMB: the dive itself, then a core pop and a big ring where she lands. */
export class DiveMove {
  private readonly ring: FireRing;
  private readonly popped = new Set<string>();

  constructor(private readonly context: AbilityContext, private readonly cooldown: Cooldown) {
    const t = () => selection(context).fire;
    this.ring = new FireRing({
      ability: '4v4t4r.slam',
      radius: (v) => v.slamRadius,
      time: (v) => v.slamTime,
      hit: {
        get damage() { return t().slamDamage; },
        get baseKnockback() { return t().slamBase; },
        get knockbackGrowth() { return t().slamGrowth; },
        get launchAngle() { return t().slamAngle; },
      },
    });
    context.motor.registerState(new DiveState(selection(context).fire, () => this.impact()));
  }

  get visual() { return this.ring.mesh; }

  start(ctx: AbilityContext): void {
    ctx.motor.requestState(DIVE_ID);
    ctx.events.emit('ability:used', { ability: '4v4t4r.secondary', variant: 'fireDive' });
  }

  tick(ctx: AbilityContext, dt: number): void {
    this.ring.tick(ctx, selection(ctx).fire, dt);
  }

  reset(): void { this.ring.reset(); }

  present(t: FireTuning, frameDt: number): void {
    this.ring.present(t, frameDt);
  }

  private impact(): void {
    const ctx = this.context;
    const t = selection(ctx).fire;
    const at = ctx.self.position;
    this.cooldown.start(t.ringCooldown);
    this.popped.clear();
    const hit = {
      damage: t.slamCoreDamage, baseKnockback: 0, knockbackGrowth: 0, launchAngle: 90, fixedLaunch: t.slamCorePop,
    };
    for (const c of ctx.combat.all) {
      if (c.id === ctx.self.id || areAllies(ctx.self, c)) continue;
      const distance = Math.hypot(c.position.x - at.x, c.position.z - at.z);
      if (distance - c.radius > t.slamCoreRadius || Math.abs(c.position.y - at.y) > t.clapHeight) continue;
      this.popped.add(c.id);
      ctx.combat.dealHit(c, hit, up, ctx.self.id, '4v4t4r.slamCore', chestOf(c, chest));
      applyBurn(ctx, t, c.id);
    }
    this.ring.start(ctx, t, at, this.popped);
    ctx.events.emit('combat:explosion', { x: at.x, y: at.y + 0.3, z: at.z, radius: t.slamCoreRadius * 1.6 });
    ctx.events.emit('ability:used', { ability: '4v4t4r.secondary', variant: 'fireSlam' });
  }
}
