import { Vector3 } from 'three';
import { SOLIDS } from '../../physics/collisionGroups';
import { createHit, type PhysicsWorld } from '../../physics/PhysicsWorld';
import { GATE } from '../../world/colosseum/layout';
import { mulberry32 } from '../../world/levelKit';
import type { CombatWorld } from '../CombatWorld';
import { chestOf, rayCapsule } from '../hitTests';
import { hordeGroups, type CombatTuning } from '../tuning';
import type { Combatant, HitSpec } from '../types';
import { approach, BASE_RADIUS, cell, clearSpawn, STRIDE } from './arenaFloor';
import { CHARGE, FLIGHT, RAISE, SLAM, STAFF, staffContact } from './staff';
import { Mannequin } from './Mannequin';
import { CROUCH, GiantRig, SWEEP, SWING } from './GiantRig';

const _from = new Vector3(), _to = new Vector3(), _dir = new Vector3();
const _wall = createHit();
const _hand = new Vector3(), _travel = new Vector3();
const _low = new Vector3(), _high = new Vector3();
export const WINDUP = 0.42;
export const PUNCH = 0.24;

export function detail(distanceSq: number): number {
  return distanceSq < 36 ? 0 : distanceSq < 256 ? 1 : distanceSq < 1296 ? 2 : distanceSq < 5625 ? 3 : 4;
}

/** A fixed-step group. Every member is a real combat target, including the distant mesh tiers. */
export class ArenaHorde {
  readonly members: Mannequin[] = [];
  private readonly grids: { scale: number; head: Int32Array; start: number; end: number }[] = [];
  private readonly separation = new Vector3();
  private readonly hit: HitSpec = { damage: 0, baseKnockback: 4.5, knockbackGrowth: 2, launchAngle: 20 };
  private untilAttack = 0;
  private untilSweep = 0;
  private jumpNext = false;
  private readonly previousRig = new GiantRig();
  private readonly currentRig = new GiantRig();
  private frame = 0;
  private first = 0;

  constructor(
    private readonly combat: CombatWorld,
    private readonly physics: PhysicsWorld,
    private readonly tuning: CombatTuning,
    private readonly random: () => number = Math.random,
  ) {}

  reset(count: number): void {
    if (!Number.isInteger(count) || count < 0 || count > 90000) throw new RangeError('Invalid Colosseum horde size');
    for (let i = this.members.length - 1; i >= 0; i--) this.combat.remove(this.members[i]);
    this.members.length = this.frame = this.first = 0;
    this.grids.length = 0;
    this.untilAttack = 0.65;
    this.untilSweep = 0;
    if (!count) return;
    const groups = hordeGroups(count);
    const mixed = groups.length > 1;
    this.jumpNext = groups.some(g => g.scale === 2) && this.random() < 0.5;
    const random = mulberry32(count);
    const point = new Vector3();
    // Scatter the largest bodies first, then fill the gaps. Single-size presets keep their spiral.
    for (const group of groups) {
      const { scale } = group;
      const end = this.members.length + group.count;
      const head = new Int32Array(STRIDE * STRIDE).fill(-1);
      this.grids.push({ scale, head, start: this.members.length, end });
      const pad = BASE_RADIUS * (scale - 1);
      for (let i = 0; this.members.length < end; i++) {
        if (i === 180000) throw new Error('No remaining horde spawn points');
        const r = Math.sqrt(100 + (mixed ? random() * 18000 : 0.76 * i * scale ** 2));
        const a = mixed ? random() * Math.PI : i * 2.39996323;
        const x = Math.cos(a) * r, z = GATE - 20 - Math.abs(Math.sin(a)) * r;
        if (!clearSpawn(x, z, pad)) continue;
        if (mixed && this.neighbors(point.set(x, 0, z), scale) > 0) continue;
        const body = new Mannequin(this.members.length, x, z, scale);
        this.members.push(body);
        this.combat.add(body);
        if (mixed) this.insert(body, head);
      }
    }
    if (mixed) for (const grid of this.grids) grid.head.fill(-1);
  }

  private insert(m: Mannequin, head: Int32Array): void {
    const key = cell(m.previous.x, m.previous.z, m.scale);
    m.next = head[key];
    head[key] = m.index;
  }

  tick(dt: number, player: Combatant): void {
    if (!this.members.length) return;
    this.untilAttack -= dt;
    this.untilSweep -= dt;
    this.frame++;
    // Build the grid before moving anyone. Use previous positions for symmetric separation.
    for (const { head, start, end } of this.grids) {
      for (let i = start; i < end; i++) {
        const m = this.members[i];
        m.previous.copy(m.position);
        this.insert(m, head);
      }
    }
    for (let i = 0; i < this.members.length; i++) {
      const m = this.members[(i + this.first) % this.members.length];
      const p = m.position;
      // LOD and action thresholds are in unscaled mannequin space.
      const d2 = p.distanceToSquared(player.position) / (m.scale ** 2);
      const level = detail(d2);
      const interrupted = m.phase === 'stun' || m.tether || m.reel || m.hitstop > 0;
      const effects = this.combat.effectsFor(m.id);
      if (m.hitstop > 0 || effects.root > 0) {
        m.hitstop = Math.max(0, m.hitstop - dt);
        if (effects.root > 0) {
          m.velocity.set(0, 0, 0);
          m.begin('stun', 0);
        }
        continue;
      }
      m.cooldown -= dt;
      m.remaining -= dt;
      if (interrupted) {
        if (!m.reel && !m.tether && m.remaining <= 0 && m.grounded) m.begin('chase', 0);
      } else {
        if (m.phase === 'sweep') this.sweep(m, player, dt);
        if (m.phase === 'charge' && m.remaining <= 0) {
          // Commit to the takeoff line. The player can sidestep or break sight.
          const gap = Math.max(0, Math.sqrt(d2) * m.scale - 2.55);
          m.velocity.copy(m.direction).multiplyScalar(Math.min(this.tuning.enemySpeed, gap / FLIGHT));
          m.velocity.y = this.tuning.dummyGravity * (FLIGHT + dt) / 2;
          m.grounded = false;
          m.begin('vault', FLIGHT);
        }
        if (m.phase === 'vault' && m.grounded) m.begin('staff', STAFF);
        if (m.phase === 'staff' && !m.attackHit && staffContact(m, player, dt, _hand) && this.visible(m, player)) {
          m.attackHit = true;
          this.hit.damage = this.tuning.enemyPunchDamage;
          this.combat.dealHit(player, this.hit, m.direction, m.id, 'horde.staff', _hand);
        }
        if (m.phase === 'windup' && m.remaining <= 0) {
          this.strike(m, player);
          m.begin('punch', PUNCH);
        }
        if (m.phase === 'jump' || m.phase === 'vault' ? m.grounded : m.remaining <= 0) m.begin('chase', 0);
        if (m.phase === 'chase' && level === 0 && m.grounded) this.choose(m, player, d2);
        // Stagger steering at 60, 30, 15, 7.5 and 3.75 Hz. Motion stays at 60 Hz.
        if (m.phase === 'windup' || m.phase === 'punch' || m.phase === 'sweep'
          || m.phase === 'charge' || m.phase === 'staff') m.velocity.set(0, 0, 0);
        else if (m.phase !== 'jump' && m.phase !== 'vault' && (this.frame === 1 || ((this.frame + m.index) & ((1 << level) - 1)) === 0)) {
          this.steer(m, player, level, effects.slow);
        }
      }
      m.move(dt, this.tuning);
    }
    for (const { head, scale, start, end } of this.grids) {
      for (let i = start; i < end; i++) {
        const p = this.members[i].previous;
        head[cell(p.x, p.z, scale)] = -1;
      }
    }
    this.first = (this.first + 1) % this.members.length;
  }

  private choose(m: Mannequin, player: Combatant, d2: number): void {
    if (m.cooldown > 0) return;
    if (m.giant) {
      // Give giants a chance between punches even when hundreds of smaller bodies are in range.
      if (this.untilSweep > 0 || this.untilAttack > 0.3 || d2 < 0.71 ** 2 || d2 > 1.03 ** 2
        || player.position.y > m.position.y + 2 || !this.visible(m, player, true)) return;
      const dir = m.direction.subVectors(player.position, m.position).setY(0).normalize();
      m.facingYaw = Math.atan2(-dir.x, -dir.z);
      m.begin('sweep', SWEEP);
      m.cooldown = SWEEP + 2;
      this.untilSweep = SWEEP + 1.5;
      this.untilAttack = Math.max(this.tuning.hordeAttackInterval, CROUCH + SWING);
      return;
    }
    const dir = m.direction.subVectors(player.position, m.position).setY(0).normalize();
    m.facingYaw = Math.atan2(-dir.x, -dir.z);
    // One reservation at a time leaves openings even at the centre of a dense crowd.
    const range = m.guard && this.jumpNext ? 4 : 1.65;
    if (d2 < range ** 2 && this.untilAttack <= 0 && this.visible(m, player)) {
      this.untilAttack = this.tuning.hordeAttackInterval;
      if (m.guard) {
        // Roll only once per staff attack. Rerolling on every approach tick biases jumps.
        const jump = this.jumpNext;
        this.jumpNext = this.random() < 0.5;
        const delay = jump ? CHARGE + FLIGHT : 0;
        m.begin(jump ? 'charge' : 'staff', jump ? CHARGE : STAFF);
        this.untilAttack = Math.max(this.untilAttack, delay + RAISE + SLAM);
        m.cooldown = delay + STAFF + 0.8;
      } else {
        m.begin('windup', WINDUP);
        m.cooldown = 1.65;
      }
      return;
    }
    const roll = (m.index * 73 + this.frame * 17) % 100;
    if (!m.guard && d2 > 7 && roll < this.tuning.enemyLeapChance) {
      m.begin('jump', 0);
      m.velocity.copy(dir).multiplyScalar(Math.min(7, (Math.sqrt(d2) - 1) * m.scale / 0.56));
      m.velocity.y = this.tuning.dummyGravity * 0.28;
      m.grounded = false;
    } else if (roll < 25) m.begin('dodge', 0.26);
    else if (d2 < 11 && roll < 72) m.begin('circle', 0.65);
    else { m.cooldown = 0.16; return; }
    m.cooldown = 1 + (m.index % 8) * 0.1;
  }

  private steer(m: Mannequin, player: Combatant, level: number, slow: number): void {
    const p = m.previous, dir = m.direction;
    approach(p, player.position, dir, m.radius - BASE_RADIUS);
    m.facingYaw = Math.atan2(-dir.x, -dir.z);
    const side = m.index % 2 ? 1 : -1;
    const distance = Math.sqrt(p.distanceToSquared(player.position));
    const standoff = (m.giant ? 0.89 : 1.15) * m.scale;
    let forward = Math.min(this.tuning.enemySpeed, (distance - standoff) * 2.1);
    let strafe = 0;
    if (m.phase === 'circle') { forward = (distance - 2 * m.scale) * 2; strafe = 3 * side; }
    if (m.phase === 'dodge') { forward = -2; strafe = 6 * side; }
    const neighbors = this.neighbors(p, m.scale, m.index);
    const { x, z } = this.separation;
    forward /= 1 + 0.22 * neighbors * neighbors;
    const strength = 18 / (1 << level);
    const v = m.velocity;
    const speed = 1 - slow;
    v.x = (dir.x * forward - dir.z * strafe + strength * x) * speed;
    v.z = (dir.z * forward + dir.x * strafe + strength * z) * speed;
    if (v.lengthSq() > this.tuning.enemySpeed ** 2) v.setLength(this.tuning.enemySpeed);
  }

  /** Each size has its own grid so only pairs involving giants need a wide search. */
  private neighbors(p: Vector3, scale: number, self = -1): number {
    let count = 0, x = 0, z = 0;
    for (const { head, scale: size } of this.grids) {
      const spacing = 0.475 * (scale + size);
      const first = cell(p.x - spacing, p.z - spacing, size);
      const last = cell(p.x + spacing, p.z + spacing, size);
      const width = (last - first) % STRIDE;
      for (let row = first; row <= last; row += STRIDE) {
        for (let j = row; j <= row + width; j++) {
          for (let k = head[j]; k >= 0; k = this.members[k].next) {
            if (k === self) continue;
            const q = this.members[k].previous;
            const dx = p.x - q.x, dz = p.z - q.z, d2 = dx * dx + dz * dz;
            if (d2 >= spacing ** 2 || p.y - q.y > 1.3 * size || q.y - p.y > 1.3 * scale) continue;
            if (self === -1) return 1; // Spawn candidate overlaps an existing body.
            const push = spacing / Math.sqrt(d2 + 0.00001) - 1;
            x += dx * push;
            z += dz * push;
            count++;
          }
        }
      }
    }
    this.separation.set(x, 0, z);
    return count;
  }

  private sweep(m: Mannequin, player: Combatant, dt: number): void {
    const time = SWEEP - m.remaining;
    if (m.attackHit || time < CROUCH || time - dt > CROUCH + SWING) return;
    this.previousRig.pose(m, m.previous, Math.max(CROUCH, time - dt));
    this.currentRig.pose(m, m.position, Math.min(CROUCH + SWING, time));
    _low.copy(player.position).y += player.radius;
    _high.copy(player.position).y += player.height - player.radius;
    // Trace the palm and wrist between simulation ticks, including the fast middle of the arc.
    for (let i = 0; i < 2; i++) {
      const y = i ? -0.29 : -0.40;
      _hand.set(0, y, 0).applyMatrix4(this.previousRig.right.forearm);
      _travel.set(0, y, 0).applyMatrix4(this.currentRig.right.forearm).sub(_hand);
      const length = _travel.length();
      if (!length) continue;
      _travel.normalize();
      const distance = rayCapsule(_hand, _travel, length, _low, _high, player.radius + 0.075 * m.scale);
      if (distance < 0 || !this.visible(m, player, true)) continue;
      m.attackHit = true;
      this.hit.damage = this.tuning.enemyPunchDamage;
      this.combat.dealHit(player, this.hit, _travel, m.id, 'horde.sweep', _hand.addScaledVector(_travel, distance));
      break;
    }
  }

  private visible(m: Mannequin, player: Combatant, low = false): boolean {
    chestOf(m, _from);
    chestOf(player, _to);
    if (low) _from.y = m.position.y + 1;
    const length = _dir.subVectors(_to, _from).length();
    _dir.normalize();
    return !this.physics.raycast(_from, _dir, length, SOLIDS, _wall)
      && this.combat.sightDistance(_from, _dir, length, m.id) >= length;
  }

  private strike(m: Mannequin, player: Combatant): void {
    const dx = player.position.x - m.position.x, dz = player.position.z - m.position.z;
    if (m.position.distanceToSquared(player.position) > (1.95 * m.scale) ** 2
      || dx * m.direction.x + dz * m.direction.z < 0 || !this.visible(m, player)) return;
    this.hit.damage = this.tuning.enemyPunchDamage;
    this.combat.dealHit(player, this.hit, _dir, m.id, 'horde.punch', _to);
  }
}
