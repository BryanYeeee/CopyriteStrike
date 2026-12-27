// J's big attack for the demon sword: twirl, lift a leg, and bat them to the grass sword's tip
// (§9.3). A reel flies them there, so percent and weight make no difference.
import { Vector3 } from 'three';
import type { Combatant, HitSpec, Reel } from '../../../../combat/types';
import type { AbilityContext } from '../../../types';
import type { Duo } from '../../duo/Duo';
import type { HeavyMove } from '../../heavy/HeavyMove';
import { reachTo, SHOULDER_HEIGHT } from '../targeting';
import { aheadOfF } from './aheadOfF';
import type { Setup } from './Setup';

const _from = new Vector3();
const _way = new Vector3();
const SPARK = 0xffe2a8;
/** The follow-through, for the animation only (s). */
const FOLLOW = 0.3;
/** Extra time for the flight before it gives up on a blocked way (s). */
const LATE = 0.2;

export class Bat {
  private phase: 'off' | 'swing' | 'flight' = 'off';
  private time = 0;
  private target: Combatant | null = null;
  private readonly reel: Reel = { point: new Vector3(), speed: 0, popUp: 0, stun: 0, timeLeft: 0 };
  private readonly hit: HitSpec = {
    damage: 0, baseKnockback: 0, knockbackGrowth: 0, launchAngle: 0, stun: 0, sparkColor: SPARK,
  };

  get active(): boolean { return this.phase !== 'off'; }

  begin(ctx: AbilityContext, { demon: t }: HeavyMove, target: Combatant, rate: number): void {
    this.phase = 'swing';
    this.time = 0;
    this.target = target;
    const contact = t.batTwirl + t.batLift + t.batSwing;
    ctx.events.emit('ability:used', {
      ability: 'fnj.big', variant: 'bat', x: target.position.x, y: target.position.y + target.height * 0.5, z: target.position.z,
      duration: (contact + FOLLOW) / rate, charge: contact / (contact + FOLLOW),
    });
  }

  update(
    ctx: AbilityContext, duo: Duo, heavy: HeavyMove, setup: Setup, forward: Readonly<Vector3>, _rate: number, dt: number,
  ): void {
    if (!this.active) return;
    const { target, reel } = this;
    const t = heavy.demon;
    if (!target || ctx.combat.get(target.id) !== target) {
      this.stop(setup);
      return;
    }
    if (this.phase === 'flight') {
      if (target.reel === reel) return;
      this.phase = 'off';
      this.target = null;
      setup.place(t.batStun);
      return;
    }
    this.time += dt;
    if (this.time < t.batTwirl + t.batLift + t.batSwing - 1e-9) return;
    _from.copy(duo.jLeads ? ctx.self.position : duo.partner.position).y += SHOULDER_HEIGHT;
    if (target.reel || reachTo(ctx, target, _from, t.batRange) === Infinity) {
      this.stop(setup);
      return;
    }
    // The middle of the tip zone, where the grass sword cracks.
    aheadOfF(ctx, duo, forward, heavy.grass.reach - heavy.grass.tipZone / 2, reel.point);
    this.hit.damage = t.batDamage;
    this.hit.stun = t.batStun;
    _way.subVectors(reel.point, target.position);
    _from.copy(target.position).y += target.height / 2;
    ctx.combat.dealHit(target, this.hit, _way, ctx.self.id, 'fnj.bat', _from);
    reel.speed = t.batSpeed;
    reel.stun = t.batStun;
    reel.timeLeft = _way.length() / t.batSpeed + LATE;
    target.tether = null;
    target.reel = reel; // after the hit, which clears any reel
    setup.strike();
    this.phase = 'flight';
  }

  /** Interrupted. Someone already batted away flies on. */
  stop(setup: Setup): void {
    if (!this.active) return;
    this.phase = 'off';
    this.target = null;
    setup.end();
  }
}
