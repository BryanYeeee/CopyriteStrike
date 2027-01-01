// The cannon in the rattle's place: it sways on the end of the raised tail, rattles, swings round
// onto the player and fires. Sim only.
import { MathUtils, Vector3 } from 'three';
import { clamp, damp, lerp } from '../../../core/math';
import type { Combatant } from '../../types';
import { GUN, LENGTH } from './anatomy';
import type { Shells } from './Shells';
import type { Spine } from './Spine';
import type { RattlesnakeJakeTuning } from './tuning';

/** Enraged, he takes this share of the usual time to aim, and sends his rockets off this steeply. */
const HASTY = 0.6, LOB = 0.6;
const _root = new Vector3(), _to = new Vector3(), _idle = new Vector3(), _muzzle = new Vector3();

export class TailGun {
  /** Which way it points, now and a tick ago. */
  readonly way = new Vector3(0, 1, 0);
  readonly before = new Vector3(0, 1, 0);
  /** How far it is into lining up a shot, 0–1. */
  aim = 0;
  /** Seconds since it last fired. */
  sinceShot = Infinity;
  broken = false;
  private untilShot = 0;

  constructor(
    private readonly spine: Spine, private readonly shells: Shells, private readonly tuning: RattlesnakeJakeTuning,
    private readonly tell: (kind: 'aim' | 'fire', at: Vector3) => void,
  ) {}

  reset(): void {
    this.way.set(0, 1, 0);
    this.before.copy(this.way);
    this.aim = 0;
    this.sinceShot = Infinity;
    this.broken = false;
    this.untilShot = this.tuning.fireEvery;
  }

  /** Holds its fire for at least this long (s). */
  hold(seconds: number): void { this.untilShot = Math.max(this.untilShot, seconds); }

  muzzle(out: Vector3): Vector3 {
    return this.spine.at(LENGTH, out).addScaledVector(this.way, GUN * this.spine.girth);
  }

  tick(dt: number, target: Combatant, enraged: boolean, idle: boolean): void {
    const t = this.tuning, { way, spine } = this;
    this.before.copy(way);
    this.sinceShot += dt;
    spine.at(LENGTH, _root);
    // At rest it carries on up from the tail, swaying; wrecked, it hangs.
    spine.heading(LENGTH - 2, _idle).negate();
    _idle.y += this.broken ? -1.5 : 0.7;
    _idle.normalize();
    const ready = !this.broken && !idle && _root.y > 12;
    if (!ready) {
      this.aim = 0;
      this.hold(t.aimTime + 0.4);
    }
    const aimTime = t.aimTime * (enraged ? HASTY : 1);
    this.untilShot -= dt;
    const aiming = ready && this.untilShot < aimTime;
    if (aiming) {
      if (!this.aim) this.tell('aim', this.muzzle(_muzzle));
      this.aim = clamp(1 - this.untilShot / aimTime, 0.001, 1);
      this.lead(target);
      if (enraged) _to.setY(0).normalize().setY(LOB).normalize();
    }
    const turn = aiming ? lerp(3, 16, MathUtils.smoothstep(this.aim, 0, 0.7)) : 2.2;
    const to = aiming ? _to : _idle;
    way.set(damp(way.x, to.x, turn, dt), damp(way.y, to.y, turn, dt), damp(way.z, to.z, turn, dt));
    if (way.lengthSq() < 1e-4) way.copy(to);
    way.normalize();
    if (!aiming || this.untilShot > 0) return;
    this.muzzle(_muzzle);
    this.shells.fire(_muzzle, way, enraged);
    this.tell('fire', _muzzle);
    this.sinceShot = this.aim = 0;
    this.untilShot = t.fireEvery * (enraged ? t.rageFire : 1);
  }

  /** The way to where they will be, in `_to`. */
  private lead({ position: p, velocity: v, height }: Combatant): void {
    const t = this.tuning;
    const range = Math.max(0, _root.distanceTo(p) - GUN);
    const ahead = (t.shellLead * range) / t.shellSpeed;
    _to.set(p.x + v.x * ahead, p.y + height * 0.4, p.z + v.z * ahead).sub(_root).normalize();
  }
}
