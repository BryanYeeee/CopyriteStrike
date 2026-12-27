// J's big attack for the demon sword: twirl, lift a leg, and bat them to the grass sword's tip
// (§9.3). A reel flies them there, so percent and weight make no difference.
import { Vector3 } from 'three';
import type { Combatant, HitSpec } from '../../../../combat/types';
import { reachTo, SHOULDER_HEIGHT } from '../targeting';
import { aheadOfF } from './aheadOfF';
import type { Big, BigFrame } from './Big';

const _from = new Vector3();
const _way = new Vector3();
const SPARK = 0xffe2a8;
/** The follow-through, for the animation only (s). */
const FOLLOW = 0.42;
/** Where he swings with nobody there: this far ahead of F, at about a body's middle (m). */
const AIR = 2.2;
const MIDDLE = 0.9;

export class Bat implements Big {
  target: Combatant | null = null;
  private swinging = false;
  private time = 0;
  private readonly hit: HitSpec = {
    damage: 0, baseKnockback: 0, knockbackGrowth: 0, launchAngle: 0, stun: 0, sparkColor: SPARK,
  };

  get pending(): boolean { return this.swinging; }
  get active(): boolean { return this.swinging; }

  begin(f: BigFrame): void {
    this.swinging = true;
    this.time = 0;
    const { target } = this;
    const t = f.heavy.demon;
    if (target) _from.copy(target.position).y += target.height * 0.5;
    else aheadOfF(f.ctx, f.duo, f.forward, AIR, _from).y += MIDDLE;
    const contact = t.batTwirl + t.batLift + t.batSwing;
    const duration = contact + FOLLOW;
    f.ctx.events.emit('ability:used', {
      ability: 'fnj.big', variant: 'bat', x: _from.x, y: _from.y, z: _from.z, duration: duration / f.rate, charge: contact / duration,
    });
  }

  update(f: BigFrame): boolean {
    if (!this.swinging) return false;
    const { ctx, duo, heavy, setup } = f;
    const t = heavy.demon;
    this.time += f.dt;
    if (this.time < t.batTwirl + t.batLift + t.batSwing - 1e-9) return false;
    const { target } = this;
    this.stop();
    _from.copy(duo.jLeads ? ctx.self.position : duo.partner.position).y += SHOULDER_HEIGHT;
    if (!target) return true;
    if (ctx.combat.get(target.id) !== target || target.reel || reachTo(ctx, target, _from, t.batRange) === Infinity) {
      setup.end();
      return true;
    }
    // The middle of the tip zone, where the grass sword cracks.
    aheadOfF(ctx, duo, f.forward, heavy.grass.reach - heavy.grass.tipZone / 2, setup.point);
    this.hit.damage = t.batDamage;
    this.hit.stun = t.batStun;
    _way.subVectors(setup.point, target.position);
    _from.copy(target.position).y += target.height / 2;
    ctx.combat.dealHit(target, this.hit, _way, ctx.self.id, 'fnj.bat', _from);
    setup.send(t.batSpeed, t.batStun);
    return true;
  }

  stop(): void {
    this.swinging = false;
    this.target = null;
  }
}
