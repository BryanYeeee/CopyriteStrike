// J's spiky ball whirling round him while LMB is held on grass (§9.1): the close range the whip misses.
import { Vector3 } from 'three';
import type { HitSpec } from '../../../combat/types';
import type { AbilityContext } from '../../types';
import type { Duo } from '../duo/Duo';
import type { GrassTuning } from '../tuning';
import type { Setup } from './bigs/Setup';
import { reachTo, SHOULDER_HEIGHT } from './targeting';

/** The ball has to get going before it can hit (s). */
const SPIN_UP = 0.12;
const _centre = new Vector3();
const _way = new Vector3();
const _at = new Vector3();

export class Orbit {
  private on = false;
  /** Runs on between presses, so tapping LMB never hits faster. */
  private left = 0;
  private readonly hit: HitSpec = {
    damage: 0, baseKnockback: 1, knockbackGrowth: 0, launchAngle: 10, sparkColor: 0xffcb39,
  };

  /** `dt` is scaled by the attack speed. */
  update(ctx: AbilityContext, duo: Duo, t: GrassTuning, setup: Setup, on: boolean, dt: number): void {
    this.turn(ctx, on);
    this.left = Math.max(0, this.left - dt);
    if (!on || this.left > 1e-9) return;
    this.left = t.orbitTick;
    _centre.copy(duo.partner.position).y += SHOULDER_HEIGHT;
    this.hit.damage = t.orbitDamage;
    for (const c of ctx.combat.all) {
      if (reachTo(ctx, c, _centre, t.orbitRadius) === Infinity) continue;
      if (setup.protects(c, 'grass', false)) ctx.combat.damagePercent(c, t.orbitDamage, ctx.self.id, 'fnj.orbit');
      else {
        _way.subVectors(c.position, _centre).setY(0);
        _at.copy(c.position).y += c.height / 2;
        ctx.combat.dealHit(c, this.hit, _way, ctx.self.id, 'fnj.orbit', _at);
      }
    }
  }

  private turn(ctx: AbilityContext, on: boolean): void {
    if (on === this.on) return;
    this.on = on;
    if (on) this.left = Math.max(this.left, SPIN_UP);
    ctx.events.emit('ability:used', { ability: 'fnj.orbit', variant: on ? 'on' : 'off' });
  }

  stop(ctx: AbilityContext): void { this.turn(ctx, false); }

  reset(): void {
    this.on = false;
    this.left = 0;
  }
}
