// LMB in Blue Form (§14): a wild hit every tick from a fixed round of eight limbs, on everyone near
// him, held or not. The eighth launches whoever isn't held.
import { Vector3 } from 'three';
import type { Combatant, HitSpec } from '../../../combat/types';
import { yawFromDirection } from '../../../movement/states/common';
import type { AbilityContext, AbilityStatus } from '../../types';
import { bodyPoint, reachTo } from '../combo/targeting';
import { FIST } from '../icons';
import type { Arms } from './Arms';
import { LIMBS, SPREAD } from './limbs';
import { MIDDLE } from './spots';
import type { BlueTuning } from './tuning';

/** They barely move, so they stay in reach. */
const NUDGE = [0.5, 1, 20] as const;
const SPARK = 0x19dbd8;
const _eye = new Vector3();
const _at = new Vector3();
const _way = new Vector3();

export class Flurry {
  private wait = 0;
  private index = 0;
  private readonly found: Combatant[] = [];
  private readonly hit: HitSpec = { damage: 0, baseKnockback: 0, knockbackGrowth: 0, launchAngle: 0, sparkColor: SPARK };
  readonly state: AbilityStatus = { label: 'Flurry', icon: FIST, active: false, cooldown: 0, hold: true };

  update(ctx: AbilityContext, t: BlueTuning, arms: Arms, held: boolean, dt: number): void {
    this.wait = Math.max(0, this.wait - dt);
    this.state.active = held;
    if (!held) {
      this.index = 0;
      return;
    }
    if (this.wait > 1e-9) return;
    this.wait = this.index === LIMBS.length - 1 ? t.finishRest : t.flurryTick;
    this.strike(ctx, t, arms);
    this.index = (this.index + 1) % LIMBS.length;
  }

  private strike(ctx: AbilityContext, t: BlueTuning, arms: Arms): void {
    const { found, hit, index } = this;
    const last = index === LIMBS.length - 1;
    _eye.copy(ctx.self.position).y += MIDDLE;
    found.length = 0;
    for (const c of ctx.combat.all) {
      if (reachTo(ctx, c, _eye, t.flurryRadius) < Infinity) found.push(c);
    }
    // Shown going round them, not always at the same one.
    const shown = found.length ? found[index % found.length]! : null;
    if (shown) bodyPoint(shown, _eye.y, _at);
    else {
      const [side, up] = SPREAD[index]!, { x, z } = ctx.intents.cameraForward;
      const yaw = yawFromDirection(x, z) + side, flat = t.flurryRadius * Math.cos(up);
      _at.copy(_eye).add(_way.set(-Math.sin(yaw) * flat, t.flurryRadius * Math.sin(up), -Math.cos(yaw) * flat));
    }
    ctx.events.emit('ability:used', {
      ability: 'fnj.wild', variant: LIMBS[index], x: _at.x, y: _at.y, z: _at.z, duration: t.flurryTick, radius: found.length,
    });
    hit.damage = t.flurryDamage;
    for (const c of found) {
      const launch = last && !arms.holds(c);
      hit.baseKnockback = launch ? t.finishBase : NUDGE[0];
      hit.knockbackGrowth = launch ? t.finishGrowth : NUDGE[1];
      hit.launchAngle = launch ? t.finishAngle : NUDGE[2];
      bodyPoint(c, _eye.y, _at);
      ctx.combat.dealHit(c, hit, _way.subVectors(_at, _eye), ctx.self.id, 'fnj.wild', _at);
    }
    found.length = 0;
  }

  reset(): void {
    this.wait = this.index = 0;
    this.state.active = false;
  }
}
