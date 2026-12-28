// Shared flight, collision and ground friction for the pack and its giants.
import { Vector3 } from 'three';
import { bounceSpeed } from '../../bounce';
import type { CombatTuning } from '../../tuning';
import type { Landing, Reel, Tethered } from '../../types';
import { confine } from '../arenaFloor';
import { leash, reelIn } from '../hold';
import type { GnasherTuning } from './tuning';

const MAX_BOUNCES = 3;
/** Falls slower than this don't bounce (m/s). */
const LEAST_BOUNCE = 5;
const _intended = new Vector3();

export abstract class KnockbackBody {
  abstract readonly defeated: boolean;
  abstract readonly pad: number;
  abstract readonly flying: boolean;
  protected abstract stun(seconds: number, push: boolean): void;
  abstract tumble(): void;
  readonly previous = new Vector3();
  readonly velocity = new Vector3();
  grounded = true;
  percent = 0;
  tether: Tethered | null = null;
  reel: Reel | null = null;
  hitstop = 0;
  chain = 0;
  private bounces = 0;
  private landing?: Landing;
  spinRate = 0;

  constructor(readonly position: Vector3, protected readonly tuning: GnasherTuning) {}

  launch(v: Vector3, stun: number, stop: number, _effect?: string, landing?: Landing): void {
    const t = this.tuning;
    this.hitstop = stop * t.hitstop;
    this.chain = 0;
    this.stun(Math.max(0.15, stun), false);
    if (this.reel?.pinned) return;
    this.reel = null;
    this.landing = landing;
    this.bounces = 0;
    this.velocity.copy(v);
    const flat = Math.hypot(v.x, v.z);
    if (flat < 0.01 && Math.abs(v.y) < 0.01) return; // hurts without shoving
    const least = this.defeated ? t.killKnockback : t.leastKnockback;
    if (flat > 0.01 && flat < least) {
      this.velocity.x *= least / flat;
      this.velocity.z *= least / flat;
    }
    if (v.y >= 0) this.velocity.y = Math.max(v.y, t.knockPop * (this.defeated ? 1.4 : 1));
    this.grounded = false;
    this.tumble();
  }

  push(dv: Vector3): void {
    if (this.reel?.pinned) return;
    this.reel = null;
    this.velocity.add(dv);
    if (dv.y > 0) this.grounded = false;
    this.stun(0.1, true);
  }

  /** One tick of being thrown about. Returns how hard it struck the ground or a wall. */
  fly(dt: number, combat: CombatTuning): number {
    const t = this.tuning, p = this.position, v = this.velocity;
    if (this.reel) {
      reelIn(this, this.reel, dt);
      this.spinRate = 0;
      this.grounded = false;
      confine(p, this.previous, this.pad);
      return 0;
    }
    if (this.grounded && v.y <= 0) {
      const flat = Math.hypot(v.x, v.z);
      const keep = flat > 0 ? Math.max(0, flat - t.skidFriction * dt) / flat : 0;
      v.x *= keep;
      v.z *= keep;
      v.y = 0;
    } else {
      v.y -= combat.dummyGravity * dt;
      const drag = Math.exp(-combat.launchDrag * dt);
      v.x *= drag;
      v.z *= drag;
    }
    p.addScaledVector(v, dt);
    leash(this, dt);
    let struck = 0;
    if (p.y <= 0) {
      p.y = 0;
      const fall = -v.y;
      if (this.landing === 'stick') v.set(0, 0, 0);
      const sprung = this.landing === 'bounce' ? bounceSpeed(fall, combat) : 0;
      this.landing = undefined;
      if (fall > LEAST_BOUNCE) struck = fall;
      if (sprung > 0 || (fall > LEAST_BOUNCE && this.bounces < MAX_BOUNCES)) {
        v.y = sprung || fall * t.bodyBounce;
        this.bounces++;
        this.grounded = false;
      } else {
        v.y = 0;
        this.grounded = true;
      }
    } else this.grounded = false;
    return Math.max(struck, this.hitWalls());
  }

  /** Keeps it in the arena, rebounding off whatever stopped it. */
  private hitWalls(): number {
    const p = this.position, v = this.velocity;
    _intended.copy(p);
    confine(p, this.previous, this.pad);
    const nx = p.x - _intended.x, nz = p.z - _intended.z;
    const depth = Math.hypot(nx, nz);
    if (depth < 1e-4) return 0;
    const into = -(v.x * nx + v.z * nz) / depth;
    if (into <= 0) return 0;
    v.x += (1.5 * into * nx) / depth;
    v.z += (1.5 * into * nz) / depth;
    return into;
  }

}
