// One Gnasher's body: what a hit does to it and how it flies, bounces and skids. Sim only.
import { Vector3 } from 'three';
import { bounceSpeed } from '../../bounce';
import type { CombatTuning } from '../../tuning';
import type { Combatant, Landing, Reel, Tethered } from '../../types';
import { confine } from '../arenaFloor';
import { leash, reelIn } from '../hold';
import type { GnasherTuning } from './tuning';

export type GnasherPhase =
  | 'emerge' | 'hunt' | 'crouch' | 'leap' | 'cling' | 'skid' | 'stun' | 'rise' | 'dead';

const MAX_BOUNCES = 3;
/** Falls slower than this don't bounce (m/s). */
const LEAST_BOUNCE = 5;
const _intended = new Vector3();

export class Gnasher implements Combatant {
  readonly teamId = 'practice-opposition';
  readonly displayName = 'Gnasher';
  readonly weight = 100;
  readonly position = new Vector3();
  readonly previous = new Vector3();
  readonly velocity = new Vector3();
  facingYaw = 0;
  previousYaw = 0;
  grounded = true;
  percent = 0;
  tether: Tethered | null = null;
  reel: Reel | null = null;
  phase: GnasherPhase = 'emerge';
  /** Seconds in the phase so far, and to go. */
  clock = 0;
  remaining = 0;
  cooldown = 0;
  hitstop = 0;
  /** Seconds since it was last hurt. */
  sinceHit = Infinity;
  /** Percent already reacted to. */
  felt = 0;
  /** Tumbling, about the horizontal axis (spinX, spinZ). */
  spin = 0;
  previousSpin = 0;
  spinRate = 0;
  spinX = 1;
  spinZ = 0;
  /** Its place on the player while clinging. */
  slot = 0;
  untilBite = 0;
  /** Its own bearing around the player, and which way it circles. */
  bearing = 0;
  /** The last body that bowled it over, so one body hits it once. */
  bowledBy = '';
  /** Bodies between it and the blow that started this: 0 if it was hit directly. */
  chain = 0;
  private bounces = 0;
  private landing?: Landing;

  constructor(
    readonly id: string,
    /** Stable while it exists; the view keeps its feet by it. */
    readonly body: number,
    /** 0..1, its individual quirks. */
    readonly seed: number,
    private readonly tuning: GnasherTuning,
  ) {}

  get radius(): number { return 0.45 * this.tuning.size; }
  get height(): number { return 1.5 * this.tuning.size; }
  /** Its scale against the model: they aren't all quite alike. */
  get size(): number { return this.tuning.size * (0.94 + 0.14 * this.seed); }
  /** How far it keeps from walls, past the arena's own margin (m). */
  get pad(): number { return Math.max(0, this.radius - 0.35); }
  get defeated(): boolean { return this.percent >= this.tuning.health; }
  get flying(): boolean { return this.phase === 'stun' || this.phase === 'dead'; }

  begin(phase: GnasherPhase, seconds = 0): void {
    this.phase = phase;
    this.clock = 0;
    this.remaining = seconds;
  }

  launch(v: Vector3, stun: number, stop: number, _effect?: string, landing?: Landing): void {
    const t = this.tuning;
    this.hitstop = stop * t.hitstop;
    this.chain = 0;
    if (this.phase !== 'dead') this.begin('stun', Math.max(0.15, stun));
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
    if (this.phase !== 'dead') this.begin('stun', Math.max(0.1, this.phase === 'stun' ? this.remaining : 0));
  }

  /** Sets it spinning head over heels along its flight. */
  tumble(): void {
    const { x, z } = this.velocity;
    const flat = Math.hypot(x, z);
    if (flat > 0.5) {
      this.spinX = z / flat;
      this.spinZ = -x / flat;
    }
    this.spinRate = Math.min(17, 5 + flat * 0.55) * (0.8 + 0.4 * this.seed);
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

  /** Turns in the air; settles on its back or belly once it is down. */
  roll(dt: number): void {
    if (!this.grounded) {
      this.spin += this.spinRate * dt;
      return;
    }
    const rest = Math.PI * (this.phase === 'rise' ? 2 * Math.round(this.spin / (2 * Math.PI)) : Math.round(this.spin / Math.PI));
    this.spin = rest + (this.spin - rest) * Math.exp(-14 * dt);
  }
}
