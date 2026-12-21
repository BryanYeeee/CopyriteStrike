// The training dummy: a combatant on its own capsule that flies, bounces and settles
// (docs/combat.md §8). Sim only; DummyPresenter draws it.
import { MathUtils, Vector3 } from 'three';
import { KILL_HEIGHT } from '../../core/constants';
import type { EventBus } from '../../core/EventBus';
import type { GameEvents } from '../../core/events';
import { moveToward } from '../../core/math';
import type { DummyMotion, DummyState } from '../../multiplayer/dummyProtocol';
import { MAX_PERCENT } from '../knockback';
import { CharacterBody, type KccTuning } from '../../physics/CharacterBody';
import { createHit, type PhysicsWorld } from '../../physics/PhysicsWorld';
import { chestOf } from '../hitTests';
import type { CombatTuning } from '../tuning';
import { bounceSpeed } from '../bounce';
import type { CombatIdentity, Combatant, Landing, Reel, Tethered } from '../types';

export interface DummySpawn {
  position: readonly [number, number, number];
  yawDeg: number;
  /** Spawn on the +X edge of the route. Omit for a stationary target. */
  circleRadius?: number;
  scale?: number;
  lowHeight?: number;
  /** Its own weight, for one heavier than the usual dummy. */
  weight?: number;
}

const RADIUS = 0.4;
export const HEIGHT = 1.9;
/** How far below the feet still counts as standing (m). */
const GROUND_PROBE = 0.06;

const _move = new Vector3();
const _offset = new Vector3();

export class TrainingDummy implements Combatant {
  readonly id: string;
  readonly teamId?: string;
  readonly displayName: string;
  readonly radius: number;
  readonly standingHeight: number;
  get height(): number { return this.body.height; }

  setLow(low: boolean): void {
    if (low) this.body.setProfile('low');
    else if (this.body.profile === 'low' && this.body.canStand()) this.body.setProfile('standing');
  }
  readonly velocity = new Vector3();
  readonly previous = new Vector3();
  facingYaw: number;
  private damage = 0;
  private resetCount = 0;
  onMotion?: (motion: DummyMotion) => void;

  get percent(): number { return this.damage; }
  set percent(value: number) {
    const delta = value - this.damage;
    this.damage = value;
    if (delta !== 0) this.onMotion?.({ type: 'percent', delta });
  }
  tether: Tethered | null = null;
  reel: Reel | null = null;
  grounded = true;
  hitstun = 0;
  hitstop = 0;
  effect: string | undefined;
  /** Coming down from a slam: it will stick where it lands. */
  private stick = false;
  /** Its next landing throws it back up. */
  private bounce = false;
  /** Downward speed of the latest touchdown, for presentation (m/s). */
  landedSpeed = 0;
  private readonly body: CharacterBody;
  private readonly circleRadius: number;
  private readonly ownWeight: number | undefined;
  private readonly spawn = new Vector3();
  private readonly ground = createHit();

  constructor(
    physics: PhysicsWorld,
    private readonly collision: KccTuning,
    private readonly tuning: CombatTuning,
    private readonly events: EventBus<GameEvents>,
    spawn: DummySpawn,
    identity: CombatIdentity & { displayName?: string } = { id: 'dummy' },
  ) {
    this.id = identity.id;
    this.teamId = identity.teamId;
    this.displayName = identity.displayName ?? 'Training dummy';
    this.radius = RADIUS * (spawn.scale ?? 1);
    this.standingHeight = HEIGHT * (spawn.scale ?? 1);
    const dimensions = { radius: this.radius, standingHeight: this.standingHeight, lowHeight: spawn.lowHeight ?? this.standingHeight };
    this.body = new CharacterBody(physics, dimensions, collision);
    this.circleRadius = spawn.circleRadius ?? 0;
    this.ownWeight = spawn.weight;
    this.spawn.fromArray(spawn.position);
    this.facingYaw = MathUtils.degToRad(spawn.yawDeg);
    this.reset();
  }

  setEnabled(enabled: boolean): void { this.body.setEnabled(enabled); }

  dispose(): void {
    this.body.dispose();
  }

  get colliderHandle(): number { return this.body.colliderHandle; }

  get position(): Vector3 {
    return this.body.position;
  }

  get weight(): number {
    return this.ownWeight ?? this.tuning.dummyWeight;
  }

  launch(velocity: Vector3, hitstun: number, hitstop: number, effect?: string, landing?: Landing): void {
    this.onMotion?.({ type: 'launch', velocity: velocity.toArray(), hitstun, hitstop, effect, landing });
    if (this.reel?.pinned) {
      this.hitstun = hitstun;
      this.hitstop = hitstop;
      this.effect = effect;
      return;
    }
    this.stick = landing === 'stick';
    this.bounce = landing === 'bounce';
    this.velocity.copy(velocity);
    this.hitstun = hitstun;
    this.hitstop = hitstop;
    this.effect = effect;
    this.grounded = false;
    this.reel = null;
  }

  push(dv: Vector3): void {
    this.onMotion?.({ type: 'push', velocity: dv.toArray() });
    if (this.reel?.pinned) return;
    this.velocity.add(dv);
    this.reel = null;
    if (dv.y > 0) this.grounded = false;
  }

  reset(): void {
    this.damage = 0;
    this.resetCount++;
    this.hitstun = this.hitstop = this.landedSpeed = 0;
    this.stick = this.bounce = false;
    this.tether = null;
    this.reel = null;
    this.effect = undefined;
    this.grounded = true;
    this.velocity.set(0, 0, 0);
    this.body.teleport(this.spawn);
    this.previous.copy(this.spawn);
    this.events.emit('combat:reset', { target: this.id });
  }

  capture(): DummyState {
    return {
      position: this.position.toArray(), velocity: this.velocity.toArray(), percent: this.percent,
      grounded: this.grounded, hitstun: this.hitstun, hitstop: this.hitstop,
      landedSpeed: this.landedSpeed, effect: this.effect ?? null, reset: this.resetCount, stick: this.stick,
      bounce: this.bounce,
    };
  }

  receive(state: DummyState, snap: boolean): void {
    const reset = this.resetCount !== state.reset;
    this.resetCount = state.reset;
    if (snap || reset) {
      this.follow(_offset.fromArray(state.position));
      this.previous.copy(this.position);
    }
    this.velocity.fromArray(state.velocity);
    this.damage = state.percent;
    this.grounded = state.grounded;
    this.hitstun = state.hitstun;
    this.hitstop = state.hitstop;
    this.landedSpeed = state.landedSpeed;
    this.effect = state.effect ?? undefined;
    this.stick = state.stick ?? false;
    this.bounce = state.bounce ?? false;
    if (reset) {
      this.tether = this.reel = null;
      this.events.emit('combat:reset', { target: this.id });
    }
  }

  follow(position: Vector3): void {
    this.previous.copy(this.position);
    this.body.teleport(position);
  }

  applyMotion(motion: DummyMotion): void {
    switch (motion.type) {
      case 'percent':
        this.damage = Math.min(MAX_PERCENT, Math.max(0, this.damage + motion.delta));
        break;
      case 'push':
        this.push(_offset.fromArray(motion.velocity));
        break;
      case 'launch':
        this.launch(_offset.fromArray(motion.velocity), motion.hitstun, motion.hitstop, motion.effect, motion.landing);
        break;
    }
  }

  /** Clears `out`, then adds what is happening to it, for its HUD card. */
  statusTags(out: string[]): void {
    out.length = 0;
    if (this.hitstun > 0) out.push('STUNNED');
    if (this.tether) out.push('WEBBED');
    if (this.reel) out.push('REELED');
  }

  tick(dt: number, rooted = false, slow = 0, walk?: Vector3): void {
    this.previous.copy(this.position);
    if (rooted) {
      this.velocity.set(0, 0, 0);
      return;
    }
    if (this.hitstop > 0) {
      this.hitstop -= dt; // frozen in place: the weight of the hit
      return;
    }
    if (this.reel) {
      this.reelIn(this.reel, dt);
      return;
    }
    this.hitstun = Math.max(0, this.hitstun - dt);
    this.accelerate(dt);

    const settled = this.grounded && this.hitstun === 0;
    if (settled && !this.tether && walk) this.velocity.copy(walk).multiplyScalar(Math.max(0, 1 - slow));
    else if (settled && !this.tether && this.circleRadius > 0) this.circle(dt, slow);
    this.body.move(_move.copy(this.velocity).multiplyScalar(dt), settled, settled);
    if (this.tether) this.holdOnLine(this.tether);
    this.collide();
    this.probe(dt);
    if (this.position.y < KILL_HEIGHT) this.reset();
  }

  private circle(dt: number, slow: number): void {
    const radius = this.circleRadius;
    const speed = this.tuning.dummyCircleSpeed * Math.max(0, 1 - slow);
    const x = this.position.x - this.spawn.x + radius;
    const z = this.position.z - this.spawn.z;
    // Steer back from knockback at the same speed, without snapping to the route.
    const angle = Math.atan2(z, x) + speed * dt / radius;
    this.velocity.set(radius * Math.cos(angle) - x, 0, radius * Math.sin(angle) - z)
      .multiplyScalar(1 / dt).clampLength(0, speed);
  }

  /** Straight to the point, then a small hop so it hangs there for a follow-up. */
  private reelIn(reel: Reel, dt: number): void {
    this.grounded = false;
    if (reel.follow) {
      this.hitstun = Math.max(0, this.hitstun - dt);
      this.body.move(_offset.copy(reel.point).sub(this.position), false, false);
      if (reel.velocity) this.velocity.copy(reel.velocity);
      return;
    }
    if (reel.pinned) {
      this.hitstun = Math.max(0, this.hitstun - dt);
      this.velocity.set(0, 0, 0);
      reel.hold! -= dt;
      if (reel.hold! <= 0) this.release(reel);
      return;
    }
    reel.timeLeft -= dt;
    _offset.copy(reel.point).sub(this.position);
    const distance = _offset.length();
    const arrives = distance <= reel.speed * dt;
    if (arrives || reel.timeLeft <= 0) {
      if (arrives) this.body.move(_offset, false, false);
      if ((reel.hold ?? 0) > 0) {
        reel.pinned = true;
        this.velocity.set(0, 0, 0);
      } else this.release(reel);
      return;
    }
    this.velocity.copy(_offset).multiplyScalar(reel.speed / distance);
    this.body.move(_move.copy(this.velocity).multiplyScalar(dt), false, false);
  }

  private release(reel: Reel): void {
    reel.pinned = false;
    this.velocity.set(0, reel.popUp, 0);
    this.hitstun = reel.stun;
    this.reel = null;
  }

  private accelerate(dt: number): void {
    const t = this.tuning;
    const v = this.velocity;
    if (!this.grounded || this.hitstun > 0) {
      const keep = Math.exp(-t.launchDrag * dt);
      v.x *= keep;
      v.z *= keep;
      v.y -= t.dummyGravity * dt;
    }
    // Standing counts even with the hair of upward speed a ground contact can leave behind.
    if (this.grounded && this.hitstun === 0) {
      v.y = 0;
      const speed = Math.hypot(v.x, v.z);
      const scale = speed > 0 ? moveToward(speed, 0, t.dummyGroundFriction * dt) / speed : 0;
      v.x *= scale;
      v.z *= scale;
    }
    if (this.tether) v.multiplyScalar(Math.exp(-this.tether.holdDrag * dt));
  }

  /** A held web line is one-sided: it only stops the dummy getting further away. */
  private holdOnLine({ point, length }: Tethered): void {
    chestOf(this, _offset).sub(point);
    const distance = _offset.length();
    if (distance <= length) return;
    _offset.divideScalar(distance);
    const outward = this.velocity.dot(_offset);
    if (outward > 0) this.velocity.addScaledVector(_offset, -outward);
    this.body.move(_move.copy(_offset).multiplyScalar(length - distance), false, false);
  }

  /** While reeling from a hit it bounces off whatever it strikes; otherwise it just stops. */
  private collide(): void {
    const { dummyBounce, dummyBounceMinSpeed } = this.tuning;
    const v = this.velocity;
    for (let i = 0; i < this.body.normalCount; i++) {
      const n = this.body.normals[i]!;
      const into = v.dot(n);
      if (into >= 0) continue;
      if (this.bounce && n.y > 0.5) {
        this.bounce = false;
        const up = bounceSpeed(-v.y, this.tuning);
        if (up > 0) {
          v.y = up;
          return;
        }
      }
      if (this.stick && n.y > 0.5) {
        this.stick = false;
        v.set(0, 0, 0);
        const { x, y, z } = this.position;
        this.events.emit('combat:slammed', { target: this.id, x, y, z });
        return;
      }
      const bounces = this.hitstun > 0 && -into * dummyBounce >= dummyBounceMinSpeed;
      v.addScaledVector(n, -into * (bounces ? 1 + dummyBounce : 1));
    }
  }

  private probe(dt: number): void {
    const was = this.grounded;
    const walkable = Math.cos(MathUtils.degToRad(this.collision.maxWalkableSlope));
    this.grounded = this.velocity.y <= 0.01 &&
      this.body.probeGround(GROUND_PROBE, this.ground) && this.ground.normal.y >= walkable;
    if (!this.grounded || was) return;
    this.landedSpeed = Math.max(0, (this.previous.y - this.position.y) / dt);
  }
}
