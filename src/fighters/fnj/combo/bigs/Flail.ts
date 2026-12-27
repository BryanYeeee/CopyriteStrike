// J's big attack for the grass sword (§9.1): the ball flies at whoever he picks, hooks them and
// drags them back in front of F. While F has someone pinned, J pelts them with it instead.
import { Vector3 } from 'three';
import type { Combatant, HitSpec } from '../../../../combat/types';
import { SOLIDS } from '../../../../physics/collisionGroups';
import { createHit } from '../../../../physics/PhysicsWorld';
import { bodyPoint, reachTo, SHOULDER_HEIGHT } from '../targeting';
import { aheadOfF } from './aheadOfF';
import type { Big, BigFrame } from './Big';

const _hand = new Vector3();
const _way = new Vector3();
const _wall = createHit();
const SPARK = 0xffcb39;
/** They may run this much past its range once it is thrown (m). */
const SLACK = 3;
/** How far he throws it at nobody (m). */
const EMPTY = 14;

export class Flail implements Big {
  target: Combatant | null = null;
  /** Bring them to F, or only hit them. */
  drags = true;
  private phase: 'off' | 'wind' | 'out' | 'back' = 'off';
  private time = 0;
  private readonly ball = new Vector3();
  /** Where it is going, when it isn't at someone. */
  private readonly spot = new Vector3();
  private readonly hit: HitSpec = {
    damage: 0, baseKnockback: 0, knockbackGrowth: 0, launchAngle: 0, stun: 0, sparkColor: SPARK,
  };

  get pending(): boolean { return this.phase === 'wind' || this.phase === 'out'; }
  get active(): boolean { return this.phase !== 'off'; }

  begin(f: BigFrame): void {
    this.phase = 'wind';
    this.time = 0;
    const hand = this.hand(f);
    f.ctx.events.emit('ability:used', {
      ability: 'fnj.big', variant: 'flail', x: hand.x, y: hand.y, z: hand.z, duration: f.heavy.grass.flailWind / f.rate, charge: 1,
    });
  }

  update(f: BigFrame): boolean {
    if (!this.active) return false;
    const t = f.heavy.grass;
    const { ball } = this;
    const { setup } = f;
    const hand = this.hand(f);
    this.time += f.dt;
    if (this.phase === 'back') {
      // In front of F even while he moves.
      if (setup.sending) aheadOfF(f.ctx, f.duo, f.forward, t.flailPlace, setup.point);
      if (this.time >= ball.distanceTo(hand) / t.flailSpeed) this.phase = 'off';
      return false;
    }
    const { target } = this;
    if (target && (f.ctx.combat.get(target.id) !== target || reachTo(f.ctx, target, hand, t.flailRange + SLACK) === Infinity)) {
      this.target = null;
      if (this.drags) setup.end();
    }
    if (this.phase === 'wind') {
      if (this.time < t.flailWind - 1e-9) return false;
      this.fling(f, hand);
      return false;
    }
    if (this.target) bodyPoint(this.target, hand.y, this.spot);
    _way.subVectors(this.spot, ball);
    const gap = _way.length();
    const step = t.flailSpeed * f.dt;
    if (gap > step + (this.target?.radius ?? 0)) {
      ball.addScaledVector(_way, step / gap);
      return false;
    }
    ball.copy(this.spot);
    this.phase = 'back';
    this.time = 0;
    if (this.target) this.land(f, this.target, hand);
    this.target = null;
    return true;
  }

  private fling(f: BigFrame, hand: Vector3): void {
    const t = f.heavy.grass;
    this.phase = 'out';
    this.time = 0;
    this.ball.copy(hand);
    if (this.target) bodyPoint(this.target, hand.y, this.spot);
    else {
      const reach = Math.min(EMPTY, t.flailRange);
      const open = f.ctx.physics.raycast(hand, f.forward as Vector3, reach, SOLIDS, _wall) ? _wall.distance : reach;
      this.spot.copy(hand).addScaledVector(f.forward, open);
    }
    const { x, y, z } = this.spot;
    f.ctx.events.emit('ability:used', {
      ability: 'fnj.ball', x, y, z, duration: 2 * this.spot.distanceTo(hand) / t.flailSpeed / f.rate, charge: 0.5,
    });
  }

  private land(f: BigFrame, target: Combatant, hand: Vector3): void {
    const { ctx, setup } = f;
    const { hit, drags } = this;
    const t = f.heavy.grass;
    hit.damage = t.flailDamage;
    hit.stun = t.flailStun;
    const taken = !!target.reel;
    ctx.combat.dealHit(target, hit, _way.subVectors(this.ball, hand), ctx.self.id, 'fnj.flail', this.ball);
    if (!drags) return;
    if (taken) {
      setup.end(); // someone else has hold of them
      return;
    }
    aheadOfF(ctx, f.duo, f.forward, t.flailPlace, setup.point);
    setup.send(t.flailSpeed, t.flailStun);
  }

  private hand({ ctx, duo }: BigFrame): Vector3 {
    _hand.copy(duo.jLeads ? ctx.self.position : duo.partner.position).y += SHOULDER_HEIGHT;
    return _hand;
  }

  stop(): void {
    this.phase = 'off';
    this.target = null;
  }
}
