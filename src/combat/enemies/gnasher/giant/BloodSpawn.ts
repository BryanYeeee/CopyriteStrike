import { Vector3 } from 'three';
import type { Combatant } from '../../../types';
import { Breaker, BREAKER_LIMIT, BreakerGrab } from './Breaker';
import type { PackContext } from '../PackContext';
import { clearSpawn } from '../../arenaFloor';
import { RX } from '../../../../world/colosseum/layout';

export const BLOOD_COST = 113;
export const ORB_HEIGHT = 8;
export const LIFT = 0.45,
  GATHER = 2.55,
  HATCH = 3.2,
  LAND = 4.1;

/** The oldest BLOOD_COST spots belong to the current orb until it opens. More kills
 * queue behind them. The simulation owns both the count and the timer. */
export class BloodSpawn {
  readonly spots: Vector3[] = [];
  readonly breakers: Breaker[] = [];
  readonly corpses: Breaker[] = [];
  forming: Breaker | null = null;
  elapsed = 0;
  breakerKills = 0;
  grab: BreakerGrab | null = null;
  private grace = 0;
  private serial = 0;
  private retry = 0;

  constructor(private readonly context: PackContext) {}

  drop(at: Vector3): void {
    this.spots.push(new Vector3(at.x, 0, at.z));
  }

  clear(): void {
    for (const b of this.breakers) this.context.combat.remove(b);
    this.spots.length = this.breakers.length = this.corpses.length = 0;
    this.forming = null;
    this.breakerKills = 0;
    this.elapsed = this.retry = this.grace = 0;
    this.grab = null;
  }

  private release(): void {
    if (!this.grab) return;
    if (this.grab.owner.phase === 'hold') this.grab.owner.begin('recover');
    this.grab = null;
    this.grace = 2;
  }

  tick(dt: number, player: Combatant, yaw: number, pressed = false): void {
    if (this.grab) {
      if (!this.grab.tick(dt, pressed, player, this.context.combat)) return;
      this.release();
    }
    this.grace = Math.max(0, this.grace - dt);
    for (let i = this.corpses.length - 1; i >= 0; i--) {
      const b = this.corpses[i];
      b.tickFlight(dt);
      if (b.remaining <= 0) {
        // Count once the death burst has played, including kills from escaping a grab.
        this.breakerKills++;
        this.drop(b.position);
        this.corpses.splice(i, 1);
      }
    }
    for (let i = this.breakers.length - 1; i >= 0; i--) {
      const b = this.breakers[i];
      if (b.defeated) {
        this.context.combat.remove(b);
        this.breakers.splice(i, 1);
        b.die(player);
        this.corpses.push(b);
        this.context.events.emit('gnasher:kills', { count: 1 });
      } else {
        b.tick(
          dt,
          player,
          this.context.tuning.speed,
          this.context.combat,
          this.breakers,
          this.grace === 0 && !player.reel,
        );
        if (b.phase === 'hold') {
          this.grab = new BreakerGrab(b);
          return;
        }
      }
    }
    if (this.breakers.length >= BREAKER_LIMIT || this.spots.length < BLOOD_COST) return;
    if (!this.forming) {
      if ((this.retry -= dt) > 0) return;
      const p = this.findSite(player.position, yaw);
      if (!p) {
        this.retry = 1;
        return;
      }
      this.forming = new Breaker(
        'breaker-' + ++this.serial,
        p,
        Math.atan2(p.x - player.position.x, p.z - player.position.z),
        this.context,
      );
      this.elapsed = 0;
    }
    this.elapsed += dt;
    if (this.elapsed < LAND) return;
    this.spots.splice(0, BLOOD_COST);
    this.context.combat.add(this.forming);
    this.breakers.push(this.forming);
    this.forming = null;
    this.elapsed = 0;
  }

  /** Start ahead of the camera so the player can see the rise. Leave room for
   * the 26 m stance, including the tower and plinths outside the crowd grid. */
  private findSite(player: Vector3, yaw: number): Vector3 | null {
    const pad = 13;
    // Prefer a nearby point inside the view, even if the nearest ring is blocked.
    let fallback: Vector3 | null = null;
    for (let r = 26; r < RX * 2; r += 6) {
      const steps = Math.ceil((2 * Math.PI * r) / 6);
      for (let i = 0; i < steps; i++) {
        const angle = yaw + (Math.ceil(i / 2) * (i % 2 ? 1 : -1) * 2 * Math.PI) / steps;
        const x = player.x - Math.sin(angle) * r,
          z = player.z - Math.cos(angle) * r;
        if (!clearSpawn(x, z, pad)) continue;
        if (this.breakers.some((b) => (b.position.x - x) ** 2 + (b.position.z - z) ** 2 < (pad * 2) ** 2)) continue;
        if (Math.abs(angle - yaw) < 0.6) return new Vector3(x, 0, z);
        fallback ??= new Vector3(x, 0, z);
        break;
      }
      if (fallback && r >= 44) break;
    }
    return fallback;
  }
}
