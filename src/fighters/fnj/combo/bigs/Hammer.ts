// J's big attack for the night sword: grab, pull in front of F, and slam flat (§9.2).
// It carries them to an exact spot, so percent and weight make no difference.
import { Vector3 } from 'three';
import type { Combatant, HitSpec, Reel } from '../../../../combat/types';
import type { AbilityContext } from '../../../types';
import { facingDirection } from '../../../../movement/states/common';
import type { Duo } from '../../duo/Duo';
import type { NightTuning } from '../../tuning';
import { reachTo, SHOULDER_HEIGHT } from '../targeting';
import type { Setup } from './Setup';

const _down = new Vector3(0, -1, 0);
const _at = new Vector3();
const _ahead = new Vector3();
const SPARK = 0xffb02e;
/** The swing after the slam, for the animation only (s). */
const SETTLE = 0.22;

type Phase = 'off' | 'reach' | 'pull' | 'slam';

export class Hammer {
  private phase: Phase = 'off';
  private time = 0;
  private target: Combatant | null = null;
  private readonly from = new Vector3();
  private readonly reel: Reel = {
    point: new Vector3(), speed: 0, popUp: 0, stun: 0, timeLeft: Infinity, follow: true, pinned: true,
  };
  private readonly hit: HitSpec = {
    damage: 0, baseKnockback: 0, knockbackGrowth: 0, launchAngle: 0, stun: 0, landing: 'stick', sparkColor: SPARK,
  };

  get active(): boolean { return this.phase !== 'off'; }

  begin(ctx: AbilityContext, t: NightTuning, target: Combatant, rate: number): void {
    this.phase = 'reach';
    this.time = 0;
    this.target = target;
    this.show(ctx, 'grab', target, t.hammerGrab / rate, (t.hammerGrab + t.hammerPull) / rate);
  }

  /** `forward`: the leader's aim. `dt` is scaled by the attack speed. */
  update(
    ctx: AbilityContext, duo: Duo, t: NightTuning, setup: Setup, forward: Readonly<Vector3>, rate: number, dt: number,
  ): void {
    if (!this.active) return;
    const { target, reel } = this;
    if (!target || ctx.combat.get(target.id) !== target || (this.phase !== 'reach' && target.reel !== reel)) {
      this.stop(setup);
      return;
    }
    this.time += dt;
    if (this.phase === 'reach') {
      if (this.time < t.hammerGrab - 1e-9) return;
      _at.copy(duo.jLeads ? ctx.self.position : duo.partner.position).y += SHOULDER_HEIGHT;
      if (target.reel || reachTo(ctx, target, _at, t.hammerRange) === Infinity) {
        this.stop(setup);
        return;
      }
      this.time -= t.hammerGrab;
      this.phase = 'pull';
      this.from.copy(target.position);
      reel.point.copy(this.from);
      reel.pinned = true;
      target.tether = null;
      target.reel = reel;
    }
    // In front of F even while he moves, until the slam.
    if (duo.jLeads) facingDirection(duo.partner.yaw, _ahead);
    else _ahead.copy(forward);
    _at.copy(duo.jLeads ? duo.partner.position : ctx.self.position).addScaledVector(_ahead, t.hammerPlace);
    const share = this.phase === 'pull' && t.hammerPull > 0 ? Math.min(1, this.time / t.hammerPull) : 1;
    reel.point.lerpVectors(this.from, _at, share);
    if (this.phase === 'pull') {
      if (this.time < t.hammerPull - 1e-9) return;
      this.time -= t.hammerPull;
      this.phase = 'slam';
      this.show(ctx, 'hammer', target, t.hammerSlam / rate, (t.hammerSlam + SETTLE) / rate);
    }
    if (this.time < t.hammerSlam - 1e-9) return;
    this.slam(ctx, t, setup, target);
  }

  private slam(ctx: AbilityContext, t: NightTuning, setup: Setup, target: Combatant): void {
    const { hit } = this;
    this.letGo();
    this.phase = 'off';
    this.target = null;
    hit.damage = t.hammerDamage;
    hit.stun = t.hammerStun;
    _at.copy(target.position).y += target.height;
    ctx.combat.dealHit(target, hit, _down, ctx.self.id, 'fnj.hammer', _at);
    ctx.events.emit('ability:used', {
      ability: 'fnj.crack', x: target.position.x, y: target.position.y, z: target.position.z, radius: t.hammerPlace,
    });
    setup.place(t.hammerStun);
  }

  private show(ctx: AbilityContext, variant: 'grab' | 'hammer', target: Combatant, contact: number, duration: number): void {
    ctx.events.emit('ability:used', {
      ability: 'fnj.big', variant, x: target.position.x, y: target.position.y + target.height * 0.6, z: target.position.z,
      duration, charge: contact / duration,
    });
  }

  private letGo(): void {
    if (this.target?.reel === this.reel) this.target.reel = null;
  }

  stop(setup: Setup): void {
    if (!this.active) return;
    this.letGo();
    this.phase = 'off';
    this.target = null;
    setup.end();
  }
}
