import { Vector3 } from 'three';
import { zoneAt } from '../../world/colosseum/zones';
import { bounceSpeed } from '../bounce';
import type { CombatTuning } from '../tuning';
import type { Combatant, Landing, Reel, Tethered } from '../types';
import { crouchAmount, SWEEP } from './GiantRig';
import { LEGION_HEIGHT, legionType, type Legion } from './legion';
import { BASE_RADIUS, confine } from './arenaFloor';
import type { Patrol } from './patrol';

export type Motion = 'patrol' | 'return' | 'chase' | 'circle' | 'dodge' | 'jump' | 'windup' | 'punch' | 'charge' | 'vault' | 'staff' | 'sweep' | 'stun';

export class Mannequin implements Combatant {
  readonly id: string;
  readonly teamId = 'practice-opposition';
  readonly displayName: string;
  readonly giant: boolean;
  readonly guard: boolean;
  readonly legion?: Legion;
  attackHit = false;
  readonly radius: number;
  get height(): number {
    if (this.legion) return LEGION_HEIGHT * this.scale;
    const drop = this.phase === 'sweep' ? crouchAmount(SWEEP - this.remaining) : 0;
    return (1.86 - drop) * this.scale;
  }
  readonly weight = 100;
  readonly post: Vector3;
  readonly homeZone: number;
  patrol?: Patrol;
  /** Pursues in every sector. Set on enemies spawned by hand. */
  roams = false;
  readonly position = new Vector3();
  readonly previous = new Vector3();
  readonly velocity = new Vector3();
  readonly direction = new Vector3();
  tether: Tethered | null = null;
  reel: Reel | null = null;
  landing?: Landing;
  // Reuse accumulated post-mitigation damage so burn, healing and knockback agree.
  readonly maxHealth: number;
  percent = 0;
  retired = false;
  get defeated(): boolean { return this.percent >= this.maxHealth; }

  facingYaw = 0;
  grounded = true;
  hitstop = 0;
  phase: Motion = 'chase';
  remaining = 0;
  cooldown = 0;
  stride = 0;
  next = -1;

  /** `variant` picks the look within a size. */
  constructor(readonly index: number, x: number, z: number, readonly scale: number, readonly variant = index) {
    this.post = new Vector3(x, 0, z);
    this.homeZone = zoneAt(this.post);
    this.giant = scale === 10;
    this.guard = scale === 2;
    // Regular 1× mannequins are persistent stress-test targets.
    this.maxHealth = this.giant ? 120 : scale === 5 ? 18 : this.guard ? 3 : Infinity;
    if (scale === 5) this.legion = legionType(variant);
    this.displayName = this.giant ? 'Armored Giant' : this.guard ? 'Staff Guard' : this.legion ?? 'Mannequin';
    this.radius = BASE_RADIUS * scale;
    this.id = 'horde-' + index;
    this.previous.set(x, 0, z);
    this.position.copy(this.previous);
    this.facingYaw = Math.PI;
    this.stride = index * 2.4;
  }

  begin(phase: Motion, seconds: number): void {
    if (phase === 'sweep' || phase === 'staff') this.attackHit = false;
    this.phase = phase;
    this.remaining = seconds;
  }

  launch(v: Vector3, stun: number, stop: number, _effect?: string, landing?: Landing): void {
    this.begin('stun', stun);
    this.hitstop = stop;
    if (this.reel?.pinned) return;
    this.reel = null;
    this.landing = landing;
    this.velocity.copy(v);
    this.grounded = false;
  }

  push(dv: Vector3): void {
    if (this.reel?.pinned) return;
    this.reel = null;
    this.velocity.add(dv);
    if (dv.y > 0) this.grounded = false;
    this.begin('stun', Math.max(0.1, this.phase === 'stun' ? this.remaining : 0));
  }

  move(dt: number, tuning: CombatTuning): void {
    const p = this.position, v = this.velocity, reel = this.reel;
    if (reel) {
      this.begin('stun', reel.stun);
      reel.timeLeft -= dt;
      v.copy(reel.point).sub(p).multiplyScalar(1 / dt);
      if (!reel.follow) v.clampLength(0, reel.speed);
      p.addScaledVector(v, dt);
      if (!reel.follow && (reel.timeLeft <= 0 || p.distanceToSquared(reel.point) < 0.002)) {
        if ((reel.hold ?? 0) > 0) {
          reel.pinned = true;
          reel.hold! -= dt;
        } else {
          this.reel = null;
          v.set(0, reel.popUp, 0);
        }
      }
    } else {
      if (!this.grounded || v.y > 0) v.y -= tuning.dummyGravity * dt;
      if (this.phase === 'stun' || this.tether) {
        const drag = Math.exp(-tuning.launchDrag * dt);
        v.x *= drag;
        v.z *= drag;
      }
      p.addScaledVector(v, dt);
      if (this.tether) {
        const { point, length, holdDrag } = this.tether;
        p.sub(point).clampLength(0, length).add(point);
        v.multiplyScalar(Math.exp(-holdDrag * dt));
      }
    }
    this.grounded = p.y <= 0 && v.y <= 0;
    if (this.grounded) {
      p.y = 0;
      if (this.landing === 'stick') v.set(0, 0, 0);
      v.y = this.landing === 'bounce' ? bounceSpeed(-v.y, tuning) : 0;
      this.landing = undefined;
      if (v.y > 0) this.grounded = false;
    }
    confine(p, this.previous, this.radius - BASE_RADIUS);
    const dx = p.x - this.previous.x, dz = p.z - this.previous.z;
    this.stride += Math.sqrt(dx * dx + dz * dz) * 3.3 / this.scale;
  }
}
