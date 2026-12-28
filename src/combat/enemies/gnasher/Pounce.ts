// Their one attack: take turns leaping on the player, hang on and bite until thrown off.
import { Vector3 } from 'three';
import { angleDelta, clamp } from '../../../core/math';
import type { HitSpec } from '../../types';
import { confine } from '../arenaFloor';
import type { Gnasher } from './Gnasher';
import type { PackContext } from './PackContext';
import { clingAt, PILE_SLOTS } from './pile';

const SKID = 0.3;
/** A pounce starts no nearer than this at size 1, no farther than this outside the ring, at
 * someone no higher than this (m). */
const POUNCE_NEAR = 2.2, POUNCE_FAR = 5, POUNCE_HEIGHT = 6;
/** After a dodge throws them off, nobody can latch for this long (s). */
const SLIPPERY = 0.4;

const _goal = new Vector3(), _dir = new Vector3(), _out = new Vector3();

export class Pounce {
  /** Bodies on the player right now. */
  pile = 0;
  private readonly seats: (Gnasher | null)[] = Array.from({ length: PILE_SLOTS }, () => null);
  private readonly spec: HitSpec = { damage: 0, baseKnockback: 0, knockbackGrowth: 0, launchAngle: 25 };
  private readonly slow = { kind: 'slow' as const, magnitude: 0, duration: 0.1 };
  private untilLeap = 0;
  private turn = 0;
  private slippery = 0;

  constructor(private readonly pack: PackContext) {}

  clear(): void {
    this.pile = 0;
    this.seats.fill(null);
  }

  tick(dt: number): void {
    this.slippery -= dt;
    this.untilLeap -= dt;
  }

  /** Frees its place once something has knocked it off. */
  release(g: Gnasher): void {
    if (g.phase !== 'cling' && this.seats[g.slot] === g) this.seats[g.slot] = null;
  }

  /** A dodge, an air jump or sheer speed throws the whole pile off. */
  shake(members: readonly Gnasher[], dodged: boolean): void {
    if (dodged) this.slippery = SLIPPERY;
    const { player } = this.pack;
    const { x, z } = player.velocity;
    if (!this.pile || !(dodged || Math.hypot(x, z) > this.pack.tuning.shakeSpeed)) return;
    for (const g of members) if (g.phase === 'cling') this.fling(g, this.pack.tuning.shedSpeed, this.pack.tuning.shedDamage);
    _out.copy(player.position).y += player.height / 2;
    this.pack.show('shed', _out, x, 0, z, 6 + 3 * this.pile);
  }

  /** Lets the next one in line wind up, while the player still has room on them. */
  pounce(members: readonly Gnasher[]): void {
    if (this.untilLeap > 0) return;
    let busy = 0;
    for (const g of members) if (g.phase === 'crouch' || g.phase === 'leap' || g.phase === 'cling') busy++;
    if (busy >= this.pack.tuning.maxPile + 2) return;
    const n = members.length;
    for (let i = 0; i < n; i++) {
      const g = members[(this.turn + i) % n];
      if (g.phase !== 'hunt' || g.cooldown > 0 || !this.inReach(g)) continue;
      // Step on by a stride that isn't a neighbour's, so they come from different sides.
      this.turn = (this.turn + i + 1 + Math.floor(n * 0.38)) % n;
      this.untilLeap = this.pack.tuning.leapInterval * (0.5 + this.pack.random());
      g.begin('crouch', this.pack.tuning.windup * (0.85 + 0.3 * this.pack.random()));
      return;
    }
  }

  private inReach(g: Gnasher): boolean {
    const { position: at } = this.pack.player;
    const d = Math.hypot(at.x - g.position.x, at.z - g.position.z);
    const { size, ringRadius } = this.pack.tuning;
    return d > POUNCE_NEAR * size && d < ringRadius + POUNCE_FAR && at.y - g.position.y < POUNCE_HEIGHT;
  }

  leap(g: Gnasher): void {
    const { position: at, velocity: v, height } = this.pack.player;
    const flat = Math.hypot(at.x - g.position.x, at.z - g.position.z);
    const time = clamp(flat / this.pack.tuning.leapSpeed, 0.3, 0.75);
    _dir.copy(at).sub(g.position);
    g.velocity.set(
      _dir.x / time + v.x * 0.6,
      (_dir.y + height * 0.25) / time + (this.pack.combatTuning.dummyGravity * time) / 2,
      _dir.z / time + v.z * 0.6,
    );
    const speed = Math.hypot(g.velocity.x, g.velocity.z);
    if (speed > 26) {
      g.velocity.x *= 26 / speed;
      g.velocity.z *= 26 / speed;
    }
    g.facingYaw = Math.atan2(-g.velocity.x, -g.velocity.z);
    g.grounded = false;
    g.begin('leap', 2);
    this.pack.show('leap', g.position, g.velocity.x, 0, g.velocity.z, speed);
  }

  soar(g: Gnasher, dt: number): void {
    const p = g.position, v = g.velocity, victim = this.pack.player;
    v.y -= this.pack.combatTuning.dummyGravity * dt;
    p.addScaledVector(v, dt);
    confine(p, g.previous, g.pad);
    if (p.y <= 0 && v.y < 0) {
      p.y = 0;
      v.y = 0;
      g.grounded = true;
      g.cooldown = 0.6 + 0.8 * this.pack.random();
      g.begin('skid', SKID);
      return;
    }
    const dx = p.x - victim.position.x, dz = p.z - victim.position.z;
    const reach = victim.radius + g.radius + 0.2;
    if (dx * dx + dz * dz > reach * reach
      || p.y > victim.position.y + victim.height || p.y + g.height * 0.8 < victim.position.y) return;
    const slot = this.slippery > 0 ? -1 : this.freeSeat();
    if (slot < 0) {
      // No room, or they slipped away: it glances off.
      const d = Math.hypot(dx, dz) || 1;
      v.set((dx / d) * 7, 5, (dz / d) * 7);
      g.begin('stun', 0.2);
      g.tumble();
      return;
    }
    this.latch(g, slot);
  }

  private freeSeat(): number {
    const most = Math.min(this.pack.tuning.maxPile, PILE_SLOTS);
    for (let i = 0; i < most; i++) if (!this.seats[i]) return i;
    return -1;
  }

  private latch(g: Gnasher, slot: number): void {
    const t = this.pack.tuning;
    this.seats[slot] = g;
    g.slot = slot;
    g.untilBite = t.biteInterval;
    // The weight of it staggers them, without taking control away.
    _out.set(g.velocity.x, 0, g.velocity.z).setLength(3.5);
    this.pack.player.push(_out);
    this.pack.combat.damagePercent(this.pack.player, t.latchDamage, g.id, 'gnasher.pounce');
    this.pack.show('latch', g.position, g.velocity.x, 0, g.velocity.z, 8);
    g.velocity.set(0, 0, 0);
    g.begin('cling', t.grip * (0.6 + 0.4 * this.pack.random()));
  }

  cling(g: Gnasher, dt: number): void {
    const victim = this.pack.player;
    g.grounded = false;
    g.facingYaw += angleDelta(g.facingYaw, clingAt(victim, g.slot, this.pack.tuning.size, _goal)) * (1 - Math.exp(-20 * dt));
    g.position.lerp(_goal, 1 - Math.exp(-30 * dt));
    g.velocity.copy(victim.velocity);
    g.untilBite -= dt;
    if (g.untilBite <= 0) {
      g.untilBite += this.pack.tuning.biteInterval;
      this.pack.combat.damagePercent(victim, this.pack.tuning.biteDamage, g.id, 'gnasher.bite');
    }
    if (g.remaining <= 0) this.fling(g, 7, 0);
  }

  /** Throws a clinger off, outward. */
  private fling(g: Gnasher, speed: number, damage: number): void {
    const { position: at, id } = this.pack.player;
    _dir.copy(g.position).sub(at).setY(0);
    if (_dir.lengthSq() < 1e-4) _dir.set(-Math.sin(g.facingYaw), 0, -Math.cos(g.facingYaw)).negate();
    _dir.normalize();
    this.seats[g.slot] = null;
    g.cooldown = 1 + this.pack.random();
    if (damage > 0) {
      this.spec.damage = damage;
      this.spec.fixedLaunch = speed;
      _goal.copy(g.position).y += g.height / 2;
      this.pack.combat.dealHit(g, this.spec, _dir, id, 'gnasher.shed', _goal);
      return;
    }
    g.velocity.copy(_dir).multiplyScalar(speed).setY(5);
    g.begin('stun', 0.2);
    g.tumble();
  }

  weighDown(members: readonly Gnasher[]): void {
    let source: Gnasher | null = null;
    this.pile = 0;
    for (const g of members) {
      if (g.phase !== 'cling') continue;
      this.pile++;
      source = g;
    }
    if (!source || this.pack.tuning.pileSlow <= 0) return;
    this.slow.magnitude = Math.min(0.7, this.pile * this.pack.tuning.pileSlow);
    this.pack.combat.applyEffect(this.pack.player.id, source.id, this.slow);
  }
}
