import { Vector3 } from 'three';
import type { CombatWorld } from '../../../CombatWorld';
import type { Combatant, HitSpec } from '../../../types';
import { KnockbackBody } from '../KnockbackBody';
import type { PackContext } from '../PackContext';
import { approach, confine } from '../../arenaFloor';

export const BREAKER_LIMIT = 3;
export const GRAB_TIME = 3,
  ESCAPE_TAPS = 8;
export const REACH = 8,
  WINDUP = 0.42,
  CHARGE = 1.05,
  SLAM_RADIUS = 9;
const JUMP_RANGE = 30;
const escapeHit: HitSpec = { damage: 15, fixedLaunch: 13, baseKnockback: 0, knockbackGrowth: 0, launchAngle: 25 };
const slam: HitSpec = { damage: 30, baseKnockback: 21, knockbackGrowth: 5, launchAngle: 55 };
const crush: HitSpec = { damage: 100, baseKnockback: 28, knockbackGrowth: 3, launchAngle: 32 };
const dir = new Vector3(),
  previous = new Vector3(),
  point = new Vector3();
type Phase = 'hunt' | 'reach' | 'hold' | 'charge' | 'leap' | 'impact' | 'recover' | 'stun' | 'dead';

export class Breaker extends KnockbackBody implements Combatant {
  readonly displayName = 'Breaker';
  readonly teamId = 'practice-opposition';
  get pad(): number {
    return this.radius;
  }
  readonly height = 12.4;
  readonly radius = 3.7;
  readonly weight = 500;
  remaining = 0;
  recoil = 0;
  readonly tiltAxis = new Vector3(1, 0, 0);
  age = 0;
  flash = 0;
  stride = 0;
  phase: Phase = 'hunt';
  time = 0;
  readonly target = new Vector3();
  private readonly start = new Vector3();
  private airTime = 0;
  private lastDamage = 0;

  constructor(
    readonly id: string,
    position: Vector3,
    public facingYaw: number,
    private readonly context: PackContext,
  ) {
    super(position, context.tuning);
  }

  get defeated(): boolean {
    return this.percent >= 120;
  }
  get flying(): boolean {
    return this.phase === 'stun' || this.phase === 'dead';
  }

  protected stun(seconds: number): void {
    if (this.phase === 'dead') return;
    this.phase = 'stun';
    this.time = 0;
    this.remaining = Math.max(this.remaining, seconds);
  }

  // A heavy body pitches into the blow instead of spinning through the floor.
  tumble(): void {
    const { x, z } = this.velocity;
    if (Math.hypot(x, z) > 0.01) this.tiltAxis.set(z, 0, -x).normalize();
    this.recoil = Math.min(0.52, this.velocity.length() * 0.026);
  }

  die(player: Combatant): void {
    this.tether = this.reel = null;
    if (!this.flying || this.velocity.lengthSq() < 1) {
      dir.subVectors(this.position, player.position).setY(0).normalize().setY(0.25);
      this.launch(dir, 0, 0);
    }
    this.phase = 'dead';
    this.flash = 0.1;
    this.remaining = this.tuning.corpseTime;
    this.burst('kill', this.velocity.length());
  }

  private burst(kind: 'slam' | 'kill' | 'pop', power: number): void {
    const v = this.velocity;
    this.context.show(kind, this.position, v.x, v.y, v.z, power, 5);
  }

  tickFlight(dt: number): void {
    if (this.hitstop > 0) {
      this.hitstop = Math.max(0, this.hitstop - dt);
      return;
    }
    if (this.phase === 'dead') this.flash = Math.max(0, this.flash - dt);
    this.previous.copy(this.position);
    this.remaining -= dt;
    this.recoil *= Math.exp(-4 * dt);
    const impact = this.fly(dt, this.context.combatTuning);
    if (impact > 5) {
      this.burst('slam', impact);
      this.recoil = Math.min(0.32, impact * 0.018);
    }
    if (this.remaining > 0) return;
    if (this.phase === 'dead') this.burst('pop', 7);
    else if (this.grounded && !this.reel && !this.tether && this.velocity.lengthSq() < 1) this.begin('hunt');
  }

  begin(phase: Phase): void {
    this.phase = phase;
    this.grounded = phase !== 'leap';
    this.time = 0;
    this.velocity.set(0, 0, 0);
  }

  tick(
    dt: number,
    victim: Combatant,
    speed: number,
    combat: CombatWorld,
    pack: readonly Breaker[],
    canGrab: boolean,
  ): void {
    this.age += dt;
    this.time += dt;
    this.flash = this.percent > this.lastDamage ? 0.1 : Math.max(0, this.flash - dt);
    this.lastDamage = this.percent;
    const p = this.position,
      at = victim.position;
    const distance = Math.hypot(at.x - p.x, at.z - p.z);
    if ((this.reel || this.tether) && !this.flying) this.stun(0.1);
    if (this.flying) return this.tickFlight(dt);
    switch (this.phase) {
      case 'hunt': {
        if (this.age < 0.55) return;
        if (distance > 0.01) this.facingYaw = Math.atan2(p.x - at.x, p.z - at.z);
        if (distance >= JUMP_RANGE) {
          // Commit to a landing point before takeoff so the warning is dodgeable.
          this.start.copy(p);
          this.target.copy(at).setY(0).sub(p).clampLength(0, 65).add(p);
          confine(this.target, p, this.radius);
          this.airTime = Math.min(1.25, 0.62 + this.target.distanceTo(p) / 100);
          this.begin('charge');
          return;
        }
        if (canGrab && distance <= REACH && at.y < 5) {
          this.begin('reach');
          return;
        }
        approach(p, at, dir, this.radius);
        for (const other of pack) {
          if (other === this || !other.grounded) continue;
          const gap = point.subVectors(p, other.position).setY(0).length();
          if (gap < 12) dir.addScaledVector(point.normalize(), (12 - gap) * 0.25);
        }
        previous.copy(p);
        p.addScaledVector(dir.normalize(), Math.min(speed * dt, Math.max(0, distance - 5)));
        confine(p, previous, this.radius);
        this.velocity.subVectors(p, previous).divideScalar(dt);
        this.stride += this.velocity.length() * dt * 0.95;
        return;
      }
      case 'reach':
        if (this.time >= WINDUP) {
          const ahead = (p.x - at.x) * Math.sin(this.facingYaw) + (p.z - at.z) * Math.cos(this.facingYaw);
          this.begin(canGrab && distance <= REACH + 1 && at.y < 5 && ahead >= 0 ? 'hold' : 'recover');
        }
        return;
      case 'hold':
        return;
      case 'charge':
        if (this.time >= CHARGE) this.begin('leap');
        return;
      case 'leap': {
        const u = Math.min(1, this.time / this.airTime);
        previous.copy(p);
        p.lerpVectors(this.start, this.target, u).y = 4 * u * (1 - u) * 13;
        this.velocity.subVectors(p, previous).divideScalar(dt);
        if (u < 1) return;
        this.begin('impact');
        if (Math.hypot(at.x - p.x, at.z - p.z) <= SLAM_RADIUS && at.y <= 3) {
          combat.dealHit(
            victim,
            slam,
            dir.subVectors(at, p),
            this.id,
            'breaker.slam',
            point.copy(at).setY(at.y + victim.height / 2),
          );
        }
        return;
      }
      case 'impact':
        if (this.time >= 0.95) this.begin('hunt');
        return;
      case 'recover':
        if (this.time >= 1.35) this.begin('hunt');
    }
  }
}

/** While the cutscene owns the local controls, only fresh jump presses count. */
export class BreakerGrab {
  time = 0;
  taps = 0;
  result: 'escaped' | 'crushed' | null = null;
  outro = 0;
  lastTap = -1;
  constructor(readonly owner: Breaker) {}

  tick(dt: number, pressed: boolean, player: Combatant, combat: CombatWorld): boolean {
    if (this.owner.defeated || this.owner.phase !== 'hold') return true;
    if (!this.result) {
      this.time += dt;
      if (pressed) {
        this.taps++;
        this.lastTap = this.time;
      }
      if (this.taps >= ESCAPE_TAPS) this.result = 'escaped';
      else if (this.time >= GRAB_TIME - 1e-8) this.result = 'crushed';
      return false;
    }
    this.outro += dt;
    if (this.outro < 0.43) return false;
    const b = this.owner;
    dir.set(-Math.sin(b.facingYaw), 0, -Math.cos(b.facingYaw));
    if (this.result === 'escaped') {
      player.launch(dir.multiplyScalar(17).setY(8), 0.1, 0);
      combat.dealHit(
        b,
        escapeHit,
        dir.negate(),
        player.id,
        'breaker.escape',
        point.copy(b.position).setY(b.position.y + 6),
      );
      b.remaining = Math.max(b.remaining, 2.5);
    } else
      combat.dealHit(
        player,
        crush,
        dir,
        b.id,
        'breaker.crush',
        point.copy(player.position).setY(player.position.y + player.height / 2),
      );
    return true;
  }
}
