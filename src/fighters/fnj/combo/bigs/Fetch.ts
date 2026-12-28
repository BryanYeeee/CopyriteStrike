// F's big attacks for grass and demon, while J leads (§10): a yank, or a quick cleave whose crack runs
// out to them and pops them up. Both bring an enemy to an exact spot in front of J, ready for his RMB.
import { Vector3 } from 'three';
import type { Combatant, HitSpec } from '../../../../combat/types';
import { bodyPoint, reachTo } from '../targeting';
import { aheadOfF, aheadOfJ, feetOf } from './aheadOfF';
import type { Big, BigFrame } from './Big';

const _eye = new Vector3();
const _at = new Vector3();
const EYE = 1.27;
/** After the contact, for the animation only (s). */
const SETTLE = 0.3;
const AIR = 3;
/** However far they are, they get there while it is still J's moment (s). */
const LONGEST = 0.15;
/** The most marks a crack leaves. */
const MARKS = 8;
const BURST = 2.4;

export class Fetch implements Big {
  target: Combatant | null = null;
  private phase: 'off' | 'wind' | 'pull' = 'off';
  private time = 0;
  private shown = false;
  private speed = 0;
  private readonly from = new Vector3();
  private readonly hit: HitSpec = { damage: 0, baseKnockback: 0, knockbackGrowth: 0, launchAngle: 0, stun: 0 };

  constructor(private readonly pops: boolean) {}

  get pending(): boolean { return this.phase === 'wind'; }
  get active(): boolean { return this.phase !== 'off'; }

  private wind(f: BigFrame): number { return this.pops ? f.heavy.flurry.popWind : f.heavy.grass.snareLash; }

  begin(f: BigFrame): void {
    this.phase = 'wind';
    this.time = 0;
    this.eye(f);
    if (this.target) bodyPoint(this.target, _eye.y, _at);
    else aheadOfF(f.ctx, f.duo, f.forward, this.pops ? AIR : f.heavy.grass.reach, _at).y = _eye.y;
    const contact = this.wind(f), duration = contact + SETTLE;
    f.ctx.events.emit('ability:used', {
      ability: 'fnj.slash', variant: (this.pops ? 'cleave' : 'snare') + (this.target ? '' : '-free'),
      x: _at.x, y: _at.y, z: _at.z, duration: duration / f.rate, charge: contact / duration,
    });
  }

  update(f: BigFrame): boolean {
    if (!this.active) return false;
    if (this.phase === 'pull') {
      this.pull(f);
      return false;
    }
    this.time += f.dt;
    if (this.time < this.wind(f) - 1e-9) return false;
    this.phase = 'off';
    const { target } = this;
    const reach = this.pops ? f.heavy.flurry.popRange : f.heavy.grass.snareRange;
    if (!target || f.ctx.combat.get(target.id) !== target || target.reel || reachTo(f.ctx, target, this.eye(f), reach) === Infinity) {
      this.target = null;
      f.setup.end();
      return true;
    }
    this.strike(f, target);
    return true;
  }

  private strike(f: BigFrame, target: Combatant): void {
    const { hit } = this;
    const { grass, flurry } = f.heavy;
    const { ctx, setup } = f;
    this.phase = 'pull';
    this.shown = false;
    this.from.copy(target.position);
    this.spot(f, setup.point);
    hit.damage = this.pops ? flurry.popDamage : grass.yankDamage;
    hit.stun = this.pops ? flurry.popStun : grass.yankStun;
    hit.sparkColor = this.pops ? 0xff2f3f : 0xa8dc3a;
    if (this.pops) this.split(f, target);
    _at.subVectors(setup.point, target.position);
    _eye.copy(target.position).y += target.height / 2;
    ctx.combat.dealHit(target, hit, _at, ctx.self.id, this.pops ? 'fnj.pop' : 'fnj.yank', _eye);
    this.speed = Math.max(this.pops ? flurry.popSpeed : grass.yankSpeed, setup.point.distanceTo(target.position) / LONGEST);
    setup.send(this.speed, hit.stun, this.pops ? flurry.popUp : 0);
  }

  /** The ground opens from his feet to theirs. */
  private split(f: BigFrame, target: Combatant): void {
    const feet = feetOf(f.ctx, f.duo, false);
    const marks = Math.min(MARKS, Math.max(1, Math.round(feet.distanceTo(target.position) / 1.5)));
    for (let i = 1; i <= marks; i++) {
      _at.lerpVectors(feet, target.position, i / marks).setY(feet.y);
      f.ctx.events.emit('ability:used', { ability: 'fnj.crack', variant: 'blood', x: _at.x, y: _at.y, z: _at.z, radius: 1 });
    }
  }

  /** In front of J even while he moves. */
  private spot(f: BigFrame, out: Vector3): Vector3 {
    const { grass, flurry } = f.heavy;
    aheadOfJ(f.ctx, f.duo, f.forward, this.pops ? flurry.popPlace : grass.yankPlace, out);
    if (this.pops) out.y += flurry.popHeight;
    return out;
  }

  private pull(f: BigFrame): void {
    const { target } = this;
    const { setup } = f;
    if (!setup.sending || !target) {
      // The ground bursts under them as they go up.
      if (this.pops && f.ctx.motor.snapshot.grounded) {
        this.spot(f, _at).y -= f.heavy.flurry.popHeight;
        f.ctx.events.emit('ability:used', { ability: 'fnj.crack', variant: 'blood', x: _at.x, y: _at.y, z: _at.z, radius: BURST });
      }
      this.end(f);
      return;
    }
    this.spot(f, setup.point);
    // The blade follows once the hit's freeze ends.
    if (this.pops || this.shown || target.position.distanceToSquared(this.from) < 1e-6) return;
    this.shown = true;
    const { x, y, z } = setup.point;
    f.ctx.events.emit('ability:used', {
      ability: 'fnj.snare', variant: 'yank', x, y: y + target.height / 2, z,
      duration: setup.point.distanceTo(target.position) / this.speed, radius: target.radius,
    });
  }

  private end(f: BigFrame): void {
    if (this.shown) f.ctx.events.emit('ability:used', { ability: 'fnj.snare', variant: 'end' });
    this.stop();
  }

  private eye(f: BigFrame): Vector3 {
    _eye.copy(feetOf(f.ctx, f.duo, false)).y += EYE;
    return _eye;
  }

  /** Interrupted: the combo's own cancel puts the blade away. */
  stop(): void {
    this.phase = 'off';
    this.shown = false;
    this.target = null;
  }
}
