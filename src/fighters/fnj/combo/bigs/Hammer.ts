// J's big attack for the night sword: grab, pull in front of F, and slam flat (§9.2).
// It carries them to an exact spot, so percent and weight make no difference.
import { Vector3 } from 'three';
import type { Combatant, HitSpec, Reel } from '../../../../combat/types';
import type { AbilityContext } from '../../../types';
import type { NightTuning } from '../../tuning';
import { reachTo, SHOULDER_HEIGHT } from '../targeting';
import { aheadOfF } from './aheadOfF';
import type { Big, BigFrame } from './Big';

const _down = new Vector3(0, -1, 0);
const _at = new Vector3();
const SPARK = 0xffb02e;
const EPS = 1e-9;
/** The swing after the slam, for the animation only (s). */
const SETTLE = 0.34;
/** Roughly a body's middle, for a grab at nobody (m). */
const MIDDLE = 0.9;

export class Hammer implements Big {
  target: Combatant | null = null;
  private phase: 'off' | 'reach' | 'pull' | 'slam' = 'off';
  private time = 0;
  private readonly from = new Vector3();
  private readonly reel: Reel = {
    point: new Vector3(), speed: 0, popUp: 0, stun: 0, timeLeft: Infinity, follow: true, pinned: true,
  };
  private readonly hit: HitSpec = {
    damage: 0, baseKnockback: 0, knockbackGrowth: 0, launchAngle: 0, stun: 0, landing: 'stick', sparkColor: SPARK,
  };

  get pending(): boolean { return this.phase !== 'off'; }
  get active(): boolean { return this.pending; }

  begin(f: BigFrame): void {
    const t = f.heavy.night;
    this.phase = 'reach';
    this.time = 0;
    this.show(f, 'grab', t.hammerGrab, t.hammerPull);
  }

  update(f: BigFrame): boolean {
    if (!this.pending) return false;
    const { ctx, duo } = f;
    const t = f.heavy.night;
    if (this.target && (ctx.combat.get(this.target.id) !== this.target ||
      (this.phase !== 'reach' && this.target.reel !== this.reel))) this.lose(f);
    this.time += f.dt;
    if (this.phase === 'reach') {
      if (this.time < t.hammerGrab - EPS) return false;
      this.time -= t.hammerGrab;
      this.phase = 'pull';
      _at.copy(duo.jLeads ? ctx.self.position : duo.partner.position).y += SHOULDER_HEIGHT;
      const { target } = this;
      if (target && (target.reel || reachTo(ctx, target, _at, t.hammerRange) === Infinity)) this.lose(f);
      else if (target) this.grab(target);
    }
    // In front of F even while he moves, until the slam.
    aheadOfF(ctx, duo, f.forward, t.hammerPlace, _at);
    const share = this.phase === 'pull' && t.hammerPull > 0 ? Math.min(1, this.time / t.hammerPull) : 1;
    this.reel.point.lerpVectors(this.from, _at, share);
    if (this.phase === 'pull') {
      if (this.time < t.hammerPull - EPS) return false;
      this.time -= t.hammerPull;
      this.phase = 'slam';
      this.show(f, 'hammer', t.hammerSlam, SETTLE);
    }
    if (this.time < t.hammerSlam - EPS) return false;
    this.slam(ctx, t, f);
    return true;
  }

  private grab(target: Combatant): void {
    this.from.copy(target.position);
    this.reel.point.copy(this.from);
    this.reel.pinned = true;
    target.tether = null;
    target.reel = this.reel;
  }

  private slam(ctx: AbilityContext, t: NightTuning, f: BigFrame): void {
    const { hit, target } = this;
    this.letGo();
    this.phase = 'off';
    this.target = null;
    if (target) _at.copy(target.position);
    ctx.events.emit('ability:used', { ability: 'fnj.crack', x: _at.x, y: _at.y, z: _at.z, radius: t.hammerPlace });
    if (!target) return;
    hit.damage = t.hammerDamage;
    hit.stun = t.hammerStun;
    _at.y += target.height;
    ctx.combat.dealHit(target, hit, _down, ctx.self.id, 'fnj.hammer', _at);
    f.setup.place(t.hammerStun);
  }

  private show(f: BigFrame, variant: 'grab' | 'hammer', contact: number, after: number): void {
    const { target } = this;
    if (target) _at.copy(target.position).y += target.height * 0.6;
    else aheadOfF(f.ctx, f.duo, f.forward, f.heavy.night.hammerPlace, _at).y += MIDDLE;
    const duration = contact + after;
    f.ctx.events.emit('ability:used', {
      ability: 'fnj.big', variant, x: _at.x, y: _at.y, z: _at.z, duration: duration / f.rate, charge: contact / duration,
    });
  }

  private letGo(): void {
    if (this.target?.reel === this.reel) this.target.reel = null;
  }

  private lose(f: BigFrame): void {
    this.letGo();
    this.target = null;
    f.setup.end();
  }

  stop(): void {
    this.letGo();
    this.phase = 'off';
    this.target = null;
  }
}
