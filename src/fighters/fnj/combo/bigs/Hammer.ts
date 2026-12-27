// J's big attack for the night sword: grab, pull in front of F, and slam flat (§9.2).
// It carries them to an exact spot, so percent and weight make no difference. By hand (§10) he aims
// it himself, and the slam hits everyone close to it.
import { Vector3 } from 'three';
import type { Combatant, HitSpec, Reel } from '../../../../combat/types';
import type { AbilityContext } from '../../../types';
import type { NightTuning } from '../../tuning';
import { reachTo, SHOULDER_HEIGHT } from '../targeting';
import { aheadOfF, feetOf } from './aheadOfF';
import type { Big, BigFrame } from './Big';

const _down = new Vector3(0, -1, 0);
const _at = new Vector3();
const _top = new Vector3();
/** The splash is measured from just off the floor (m). */
const LOW = 0.4;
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
    velocity: new Vector3(), // nobody keeps the speed they were caught at
  };
  private readonly hit: HitSpec = {
    damage: 0, baseKnockback: 0, knockbackGrowth: 0, launchAngle: 0, stun: 0, landing: 'stick', sparkColor: SPARK,
  };

  constructor(private readonly byHand = false) {}

  get pending(): boolean { return this.phase !== 'off'; }
  get active(): boolean { return this.pending; }

  begin(f: BigFrame): void {
    this.phase = 'reach';
    this.time = 0;
    this.show(f, 'grab', this.reach(f), f.heavy.night.hammerPull);
  }

  private reach(f: BigFrame): number { return this.byHand ? f.heavy.flurry.grabTime : f.heavy.night.hammerGrab; }

  /** Ahead of F; by hand, ahead of both. */
  private spot(f: BigFrame, out: Vector3): Vector3 {
    const { ctx, duo, forward } = f;
    const { hammerPlace } = f.heavy.night;
    if (!this.byHand) return aheadOfF(ctx, duo, forward, hammerPlace, out);
    return out.lerpVectors(ctx.self.position, duo.partner.position, 0.5).setY(ctx.self.position.y).addScaledVector(forward, hammerPlace);
  }

  update(f: BigFrame): boolean {
    if (!this.pending) return false;
    const { ctx, duo } = f;
    const t = f.heavy.night;
    if (this.target && (ctx.combat.get(this.target.id) !== this.target ||
      (this.phase !== 'reach' && this.target.reel !== this.reel))) this.lose(f);
    this.time += f.dt;
    if (this.phase === 'reach') {
      const reach = this.reach(f);
      if (this.time < reach - EPS) return false;
      this.time -= reach;
      this.phase = 'pull';
      _at.copy(feetOf(ctx, duo, true)).y += SHOULDER_HEIGHT;
      const { target } = this;
      if (target && (target.reel || reachTo(ctx, target, _at, this.byHand ? f.heavy.flurry.grabRange : t.hammerRange) === Infinity)) this.lose(f);
      else if (target) this.grab(target);
    }
    // In front of F even while he moves, until the slam.
    this.spot(f, _at);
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
    hit.damage = this.byHand ? f.heavy.flurry.grabDamage : t.hammerDamage;
    hit.stun = this.byHand ? f.heavy.flurry.grabStun : t.hammerStun;
    if (this.byHand) this.splash(ctx, f.heavy.flurry.grabSplash, target);
    if (!target) return;
    _at.y += target.height;
    ctx.combat.dealHit(target, hit, _down, ctx.self.id, 'fnj.hammer', _at);
    if (!this.byHand) f.setup.place(t.hammerStun);
  }

  /** Everyone else standing where it lands. `_at`: the middle, and still so after. */
  private splash(ctx: AbilityContext, radius: number, grabbed: Combatant | null): void {
    for (const c of ctx.combat.all) {
      if (c === grabbed || reachTo(ctx, c, _top.copy(_at).setY(_at.y + LOW), radius) === Infinity) continue;
      ctx.combat.dealHit(c, this.hit, _down, ctx.self.id, 'fnj.hammer', _top.copy(c.position).setY(c.position.y + c.height));
    }
  }

  private show(f: BigFrame, variant: 'grab' | 'hammer', contact: number, after: number): void {
    const { target } = this;
    if (target) _at.copy(target.position).y += target.height * 0.6;
    else this.spot(f, _at).y += MIDDLE;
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
