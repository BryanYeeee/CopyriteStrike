// How Gnashers get about on foot: a charge from afar, then a restless ring round the player.
import { MathUtils, Vector3 } from 'three';
import { angleDelta, clamp } from '../../../core/math';
import { approach, confine } from '../arenaFloor';
import { Crowd } from './Crowd';
import type { Gnasher } from './Gnasher';
import type { PackContext } from './PackContext';
import type { PackGrid } from './PackGrid';

/** Bodies of size 1 keep this far apart (m). */
export const SPACING = 1.15;
/** Past these (m) they steer every second and every fourth tick, which nobody can see. */
const DISTANT = 16, REMOTE = 32;
/** Behind the front rows the crowd mills round in rings this deep (m), neighbours opposite ways. */
const RING = 7;

const _goal = new Vector3(), _dir = new Vector3(), _wish = new Vector3();

export class Hunt {
  private readonly crowd = new Crowd();
  private beat = 0;

  constructor(private readonly pack: PackContext, private readonly grid: PackGrid) {}

  /** Once per tick, before anyone hunts. */
  muster(members: readonly Gnasher[]): void {
    this.beat++;
    this.crowd.muster(members, this.pack.player.position);
  }

  /** Runs for its own place on the ring round the player, going round them rather than through. */
  hunt(g: Gnasher, dt: number, slow: number, time: number): void {
    let steer = dt;
    const t = this.pack.tuning, p = g.position, { position: at, velocity: v } = this.pack.player;
    const speed = t.speed * (1 + (g.seed * 2 - 1) * t.speedSpread) * (1 - slow);
    const dx = p.x - at.x, dz = p.z - at.z;
    const distance = Math.hypot(dx, dz);
    if (distance > DISTANT) {
      const every = distance > REMOTE ? 4 : 2;
      if ((this.beat + g.body) % every) return this.walk(g, dt);
      steer = every * dt;
    }
    // In bursts: some tear round the ring on all fours while others rear up and stalk.
    const mood = Math.sin(time * (0.7 + g.seed) + g.seed * 40);
    const restless = mood > -0.1;
    const front = t.ringRadius + (g.body % 4) * 1.5 * t.size - (mood > 0.7 ? 1.2 : 0);
    const held = this.crowd.hold(distance, t.ringRadius - 1.5, t.size);
    const lane = Math.max(front, held);
    if (held > t.ringRadius + 5) {
      g.bearing += ((Math.floor(held / (RING * t.size)) % 2 ? 1 : -1) * (restless ? 6 : 1.5) * steer) / held;
    } else if (distance < t.ringRadius + 4) g.bearing += (g.body % 2 ? 1 : -1) * (restless ? 1.7 : 0.35) * steer;
    const now = Math.atan2(dx, dz);
    const next = now + clamp(angleDelta(now, g.bearing), -0.8, 0.8);
    const radius = Math.max(lane, distance - 7);
    const lead = Math.min(0.5, distance * 0.02);
    _goal.set(
      at.x + v.x * lead + Math.sin(next) * radius, 0, at.z + v.z * lead + Math.cos(next) * radius,
    );
    const gap = Math.hypot(_goal.x - p.x, _goal.z - p.z);
    approach(p, _goal, _dir, g.pad);
    const far = distance > Math.max(t.ringRadius, held) + 5;
    const pace = far ? speed : clamp(gap * 5, restless ? t.prowlSpeed : 0, restless ? speed * 0.7 : t.prowlSpeed);
    // A weave keeps a charging line of them ragged.
    const weave = far ? Math.sin(time * 5 + g.seed * 20) * 0.28 : 0;
    _wish.set((_dir.x - _dir.z * weave) * pace, 0, (_dir.z + _dir.x * weave) * pace);
    this.grid.spread(g.previous, SPACING * t.size, 9, _wish);
    if (_wish.lengthSq() > speed * speed) _wish.setLength(speed);
    _wish.sub(g.velocity).setY(0);
    const change = _wish.length(), most = t.accel * steer;
    if (change > most) _wish.multiplyScalar(most / change);
    g.velocity.add(_wish);
    const moving = Math.hypot(g.velocity.x, g.velocity.z);
    if (moving > t.prowlSpeed * 1.6) this.turnTo(g, Math.atan2(-g.velocity.x, -g.velocity.z), steer);
    else this.face(g, at, steer);
    this.walk(g, dt);
  }

  private walk(g: Gnasher, dt: number): void {
    g.velocity.y = 0;
    g.grounded = true;
    g.position.addScaledVector(g.velocity, dt).setY(0);
    confine(g.position, g.previous, g.pad);
  }

  brake(g: Gnasher, rate: number, dt: number): void {
    const flat = Math.hypot(g.velocity.x, g.velocity.z);
    if (flat > 0) g.velocity.multiplyScalar(Math.max(0, flat - rate * dt) / flat);
    this.walk(g, dt);
  }

  face(g: Gnasher, at: Vector3, dt: number): void {
    this.turnTo(g, Math.atan2(g.position.x - at.x, g.position.z - at.z), dt);
  }

  private turnTo(g: Gnasher, yaw: number, dt: number): void {
    const most = MathUtils.degToRad(this.pack.tuning.turnRate) * dt;
    g.facingYaw += clamp(angleDelta(g.facingYaw, yaw), -most, most);
  }
}
