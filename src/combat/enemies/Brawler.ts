import { Vector3 } from 'three';
import { angleDelta } from '../../core/math';
import { ORBIT_RATE, type Order } from './Swarm';
import { SOLIDS } from '../../physics/collisionGroups';
import { createHit, type PhysicsWorld } from '../../physics/PhysicsWorld';
import type { CombatWorld } from '../CombatWorld';
import type { TrainingDummy } from '../dummy/TrainingDummy';
import { chestOf } from '../hitTests';
import type { CombatTuning } from '../tuning';
import type { Combatant, HitSpec } from '../types';

export const CRAWLER_SIZE = { scale: 5.2, lowHeight: 5.33 } as const;

// Leave enough space down the avenue for the three giants' outstretched arms.
export const CRAWLER_SPAWNS = [[86, 0, 0], [83, 0, -8], [83, 0, 8]] as const;

type Phase = 'pursue' | 'punch' | 'crouch' | 'leap' | 'recover';
const _from = new Vector3();
const _to = new Vector3();
const _dir = new Vector3();
const _wall = createHit();
const PUNCH_TIME = 0.42;
const CROUCH_TIME = 0.48;
const FLIGHT = 0.58;

/** Drives a damageable practice body. A leap commits to a point, so a sidestep can evade it. */
export class Brawler {
  phase: Phase = 'pursue';
  elapsed = 0;
  standing = false;
  private rolled = false;
  private readonly walk = new Vector3();
  private readonly jump = new Vector3();
  private readonly hit: HitSpec = { damage: 0, baseKnockback: 0, knockbackGrowth: 0, launchAngle: 0 };

  constructor(
    readonly body: TrainingDummy,
    private readonly physics: PhysicsWorld,
    private readonly combat: CombatWorld,
    private readonly tuning: CombatTuning,
    private readonly random: () => number,
    private readonly approach?: (from: Vector3, target: Vector3, out: Vector3) => void,
  ) {}

  // Long forearms reach past the torso capsule when the giant is on all fours.
  private get reach(): number { return this.body.radius * 2; }

  get progress(): number {
    const duration = this.phase === 'punch' ? PUNCH_TIME : this.phase === 'crouch' ? CROUCH_TIME : FLIGHT;
    return Math.min(1, this.elapsed / duration);
  }

  reset(): void {
    this.body.reset();
    this.body.setLow(true);
    this.standing = false;
    this.begin('pursue');
    this.rolled = false;
  }

  private begin(phase: Phase): void {
    this.phase = phase;
    this.elapsed = 0;
  }

  tick(dt: number, player: Combatant, order?: Order): void {
    const b = this.body;
    const effects = this.combat.effectsFor(b.id);
    const interrupted = effects.root > 0 || b.hitstop > 0 || b.hitstun > 0 || b.reel || b.tether;
    this.walk.set(0, 0, 0);
    this.standing = false;
    if (interrupted) {
      this.begin('recover');
      this.rolled = false;
    } else {
      this.elapsed += dt;
      if (this.phase === 'recover' && this.elapsed >= 1.15) this.begin('pursue');
      if (this.phase === 'pursue' && b.grounded) {
        if (order) this.stalk(player, order);
        else this.pursue(player);
      } else if (this.phase === 'punch') {
        if (this.elapsed >= PUNCH_TIME) this.strike(player, false);
        else if (this.progress > 0.64 && b.position.distanceToSquared(player.position) > (this.reach - 0.1) ** 2) {
          this.walk.set(-Math.sin(b.facingYaw), 0, -Math.cos(b.facingYaw)).multiplyScalar(2.7);
        }
      } else if (this.phase === 'crouch' && this.elapsed >= CROUCH_TIME) {
        this.begin('leap');
        b.push(this.jump);
      }
    }
    if (!interrupted && b.grounded && (this.phase === 'pursue' || this.phase === 'recover')) {
      this.separate();
    }
    if (!this.standing) b.setLow(true);
    b.tick(dt, effects.root > 0, effects.slow, interrupted ? undefined : this.walk);
    if (this.phase === 'leap' && b.grounded) this.strike(player, true);
  }

  private stalk(player: Combatant, order: Order): void {
    this.rolled = false;
    const b = this.body;
    const x = b.position.x - player.position.x;
    const z = b.position.z - player.position.z;
    const distance = Math.hypot(x, z);
    if (distance > 24 || !this.visible(player)) {
      if (this.approach) {
        this.approach(b.position, player.position, this.walk);
        this.walk.setLength(this.tuning.enemySpeed);
        b.facingYaw = Math.atan2(-this.walk.x, -this.walk.z);
      }
      return;
    }
    b.facingYaw = Math.atan2(x, z);
    if (order.watch && distance > 6 && distance < 12) {
      b.setLow(false);
      this.standing = b.height === b.standingHeight;
      if (this.standing) return;
    }
    // Approach the ring radially and close angle along its tangent, never cut through the player.
    const angle = Math.atan2(z, x);
    const radial = (order.radius - distance) * 6;
    const error = angleDelta(angle, order.angle);
    const tangent = Math.max(-18, Math.min(18, error * distance * 4.8 + order.radius * ORBIT_RATE));
    const c = Math.cos(angle);
    const s = Math.sin(angle);
    this.walk.set(c * radial - s * tangent, 0, s * radial + c * tangent);
  }

  visible(player: Combatant): boolean {
    chestOf(this.body, _from);
    chestOf(player, _to);
    _dir.subVectors(_to, _from);
    const distance = _dir.length();
    if (distance < 0.001) return true;
    _dir.divideScalar(distance);
    return !this.physics.raycast(_from, _dir, distance, SOLIDS, _wall)
      && this.combat.sightDistance(_from, _dir, distance, this.body.id) >= distance;
  }

  private pursue(player: Combatant): void {
    const b = this.body;
    const dx = player.position.x - b.position.x;
    const dz = player.position.z - b.position.z;
    const distance = Math.hypot(dx, dz);
    if (distance > this.reach + 4.4) this.rolled = false;
    if (distance > 24 || !this.visible(player)) return;
    if (distance > 0.001) b.facingYaw = Math.atan2(-dx, -dz);
    const level = Math.abs(player.position.y - b.position.y) < 1.15;
    if (level && distance <= this.reach) {
      this.begin('punch');
      return;
    }
    if (level && !this.rolled && distance >= this.reach + 1 && distance <= this.reach + 3.9) {
      this.rolled = true;
      if (this.random() * 100 < this.tuning.enemyLeapChance) {
        this.begin('crouch');
        // Account for horizontal damping during flight. Stop just short of the target.
        const drag = this.tuning.launchDrag;
        const travel = drag > 0 ? -Math.expm1(-drag * FLIGHT) / drag : FLIGHT;
        this.jump.set(dx, 0, dz).setLength((distance - this.reach) / travel);
        this.jump.y = this.tuning.dummyGravity * FLIGHT / 2;
        return;
      }
    }
    if (distance <= 1.2) return;
    this.walk.set(dx, 0, dz).setLength(this.tuning.enemySpeed);
  }

  /** Steer around nearby teammates instead of piling onto the same approach line. */
  private separate(): void {
    const b = this.body;
    const speed = this.tuning.enemySpeed;
    const gap = this.phase === 'recover' ? 0.25 : 0.75;
    for (const other of this.combat.all) {
      if (other === b || other.teamId !== b.teamId || Math.abs(b.position.y - other.position.y) > 1) continue;
      _dir.subVectors(b.position, other.position).setY(0);
      const spacing = b.radius + other.radius + gap;
      const d2 = _dir.lengthSq();
      if (d2 >= spacing * spacing) continue;
      const d = Math.sqrt(d2);
      if (d < 0.001) _dir.set(0, 0, b.id < other.id ? 1 : -1);
      else _dir.divideScalar(d);
      this.walk.addScaledVector(_dir, (spacing - d) * speed * 1.8);
    }
    this.walk.clampLength(0, speed);
  }

  private strike(player: Combatant, leap: boolean): void {
    this.begin('recover');
    this.rolled = false;
    const b = this.body;
    const dx = player.position.x - b.position.x;
    const dz = player.position.z - b.position.z;
    const distance = Math.hypot(dx, dz);
    if (distance > this.reach + (leap ? 0.5 : 0) || Math.abs(player.position.y - b.position.y) > 1.25) return;
    const forward = -Math.sin(b.facingYaw) * dx - Math.cos(b.facingYaw) * dz;
    if ((!leap && forward < distance * 0.45) || !this.visible(player)) return;
    this.hit.damage = leap ? this.tuning.enemyLeapDamage : this.tuning.enemyPunchDamage;
    this.hit.baseKnockback = leap ? 8 : 4.5;
    this.hit.knockbackGrowth = leap ? 4 : 2;
    this.hit.launchAngle = leap ? 38 : 20;
    this.combat.dealHit(player, this.hit, _dir, b.id, leap ? 'brawler.leap' : 'brawler.punch', _to);
  }
}
