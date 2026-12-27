// J's big attack for the grass sword (§9.1): the ball flies at whoever he picks, hooks them and
// drags them back in front of F. While F has someone pinned, J pelts them with it instead.
import { Vector3 } from 'three';
import type { Combatant, HitSpec } from '../../../../combat/types';
import type { AbilityContext } from '../../../types';
import type { Duo } from '../../duo/Duo';
import type { HeavyMove } from '../../heavy/HeavyMove';
import type { GrassTuning } from '../../tuning';
import { bodyPoint, reachTo, SHOULDER_HEIGHT } from '../targeting';
import { aheadOfF } from './aheadOfF';
import type { Setup } from './Setup';

const _from = new Vector3();
const _way = new Vector3();
const SPARK = 0xffcb39;
/** They may run this much past its range once it is thrown (m). */
const SLACK = 3;

export class Flail {
  private phase: 'off' | 'wind' | 'out' | 'back' = 'off';
  private time = 0;
  private target: Combatant | null = null;
  /** Bring them to F, or only hit them. */
  private drags = false;
  private readonly ball = new Vector3();
  private readonly hit: HitSpec = {
    damage: 0, baseKnockback: 0, knockbackGrowth: 0, launchAngle: 0, stun: 0, sparkColor: SPARK,
  };

  get active(): boolean { return this.phase !== 'off'; }

  begin(ctx: AbilityContext, { grass: t }: HeavyMove, target: Combatant, rate: number, drags = true): void {
    this.phase = 'wind';
    this.time = 0;
    this.target = target;
    this.drags = drags;
    ctx.events.emit('ability:used', {
      ability: 'fnj.big', variant: 'flail', x: target.position.x, y: target.position.y, z: target.position.z,
      duration: t.flailWind / rate, charge: 1,
    });
  }

  /** `dt` is scaled by the attack speed. */
  update(
    ctx: AbilityContext, duo: Duo, { grass: t }: HeavyMove, setup: Setup, forward: Readonly<Vector3>, rate: number, dt: number,
  ): void {
    if (!this.active) return;
    this.time += dt;
    if (this.phase === 'back') {
      // In front of F even while he moves.
      if (this.drags && setup.sending) aheadOfF(ctx, duo, forward, t.flailPlace, setup.point);
      if (this.time >= this.ball.distanceTo(this.hand(ctx, duo)) / t.flailSpeed) this.phase = 'off';
      return;
    }
    const { target, ball } = this;
    const hand = this.hand(ctx, duo);
    if (!target || ctx.combat.get(target.id) !== target || reachTo(ctx, target, hand, t.flailRange + SLACK) === Infinity) {
      this.miss(setup);
      return;
    }
    bodyPoint(target, hand.y, _way);
    if (this.phase === 'wind') {
      if (this.time < t.flailWind - 1e-9) return;
      this.phase = 'out';
      this.time = 0;
      ball.copy(hand);
      const out = _way.distanceTo(ball) / t.flailSpeed;
      ctx.events.emit('ability:used', {
        ability: 'fnj.ball', x: _way.x, y: _way.y, z: _way.z, duration: 2 * out / rate, charge: 0.5,
      });
      return;
    }
    _way.sub(ball);
    const gap = _way.length();
    const step = t.flailSpeed * dt;
    if (gap > step + target.radius) {
      ball.addScaledVector(_way, step / gap);
      return;
    }
    ball.add(_way);
    this.land(ctx, duo, t, setup, forward, target);
  }

  private land(
    ctx: AbilityContext, duo: Duo, t: GrassTuning, setup: Setup, forward: Readonly<Vector3>, target: Combatant,
  ): void {
    this.phase = 'back';
    this.time = 0;
    const { hit, drags } = this;
    hit.damage = t.flailDamage;
    hit.stun = t.flailStun;
    const taken = !!target.reel;
    _way.subVectors(this.ball, this.hand(ctx, duo));
    ctx.combat.dealHit(target, hit, _way, ctx.self.id, 'fnj.flail', this.ball);
    if (!drags) return;
    if (taken) {
      setup.end(); // someone else has hold of them
      return;
    }
    aheadOfF(ctx, duo, forward, t.flailPlace, setup.point);
    setup.send(t.flailSpeed, t.flailStun);
  }

  private hand(ctx: AbilityContext, duo: Duo): Vector3 {
    _from.copy(duo.jLeads ? ctx.self.position : duo.partner.position).y += SHOULDER_HEIGHT;
    return _from;
  }

  private miss(setup: Setup): void {
    this.phase = 'off';
    this.target = null;
    if (this.drags) setup.end();
  }

  stop(setup: Setup): void {
    if (this.active) this.miss(setup);
  }
}
