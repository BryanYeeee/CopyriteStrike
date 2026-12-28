import { Vector3 } from 'three';
import { SOLIDS } from '../../physics/collisionGroups';
import { createHit, type PhysicsWorld } from '../../physics/PhysicsWorld';
import { RX, RZ } from '../../world/colosseum/layout';
import { canPursue, zoneAt, ZONE_ANGLE, ZONE_COUNT } from '../../world/colosseum/zones';
import { mulberry32 } from '../../world/levelKit';
import type { CombatWorld } from '../CombatWorld';
import { chestOf, rayCapsule } from '../hitTests';
import { hordeGroups, type CombatTuning } from '../tuning';
import type { Combatant, HitSpec } from '../types';
import { approach, BASE_RADIUS, cell, clearSpawn, STRIDE } from './arenaFloor';
import { CHARGE, FLIGHT, RAISE, SLAM, STAFF, staffContact } from './staff';
import { Mannequin } from './Mannequin';
import { onPatrol, patrolRoute } from './patrol';
import { spawnAhead } from './spawnAhead';
import { CROUCH, GiantRig, SWEEP, SWING } from './GiantRig';

const _from = new Vector3(), _to = new Vector3(), _dir = new Vector3();
const _wall = createHit();
const _hand = new Vector3(), _travel = new Vector3();
const _low = new Vector3(), _high = new Vector3();
export const WINDUP = 0.42;
export const PUNCH = 0.24;
/** Living hand-spawned enemies of each size. Also sizes their render batches. */
export const SPAWN_LIMIT = 50;

export function detail(distanceSq: number): number {
  return distanceSq < 36 ? 0 : distanceSq < 256 ? 1 : distanceSq < 1296 ? 2 : distanceSq < 5625 ? 3 : 4;
}

/** A fixed-step group. Every member is a real combat target, including the distant mesh tiers. */
export class ArenaHorde {
  // Stable slots are shared by the separation grids, spawn quotas and render variants.
  readonly members: Mannequin[] = [];
  alive = 0;
  /** How many of the members came from the preset. Hand-spawned ones follow them. */
  base = 0;
  private spawned = 0;
  private readonly grids: { scale: number; head: Int32Array }[] = [];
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
    for (let i = this.members.length - 1; i >= 0; i--) {
      if (!this.members[i].retired) this.combat.remove(this.members[i]);
    }
    this.alive = this.base = count;
    this.spawned = 0;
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
    // Place large bodies first. Contiguous zone quotas preserve the guard and Legion variant cycles.
    for (const group of groups) {
      const { scale } = group;
      const head = this.grid(scale);
      const pad = BASE_RADIUS * (scale - 1);
      for (let zone = 0; zone < ZONE_COUNT; zone++) {
        const quota = Math.floor(group.count / ZONE_COUNT) + Number(zone < group.count % ZONE_COUNT);
        const limit = this.members.length + quota;
        // Single-size stress presets use a sunflower spiral per sector so the largest
        // preset can fill the floor without rejection sampling a near-packed crowd.
        const samples = Math.ceil(quota * 1.08) + 3;
        for (let i = 0; this.members.length < limit; i++) {
          if (i === 180000) throw new Error('No remaining horde spawn points');
          const scatter = mixed || i >= samples;
          // Keep a lead giant on the open approach and patrols at different depths.
          const lead = scale === 10 && i === 0;
          const fraction = lead ? 0.5 : scatter ? random() : (0.5 + i * 0.61803398875) % 1;
          const r = lead ? 0.83 : Math.sqrt(scatter ? random() : (i + 0.5) / samples) * (1 - (3 + pad) / RZ);
          const angle = (zone + fraction - 0.5) * ZONE_ANGLE;
          const x = Math.sin(angle) * RX * r, z = Math.cos(angle) * RZ * r;
          if (!clearSpawn(x, z, pad)) continue;
          if (mixed && this.neighbors(point.set(x, 0, z), scale) > 0) continue;
          const body = new Mannequin(this.members.length, x, z, scale);
          if (mixed) {
            body.facingYaw = angle;
            // Each size group is a multiple of five per zone. Two pursue immediately,
            // three guard the approach until the fighter reaches their stretch of sand.
            if (body.index % 5 >= 2) {
              body.patrol = patrolRoute(body);
              if (body.patrol) body.begin('patrol', 0);
            }
          }
          this.members.push(body);
          this.combat.add(body);
          if (mixed) this.insert(body, head);
        }
      }
    }
    if (mixed) for (const grid of this.grids) grid.head.fill(-1);
  }

  /** Adds one enemy of a preset size ahead of the player. Null when its size is full. */
  spawn(scale: 2 | 5 | 10, player: Combatant, yaw: number): Mannequin | null {
    let living = 0, index = this.members.length;
    for (let i = this.base; i < this.members.length; i++) {
      const m = this.members[i];
      if (m.retired) index = i; // reuse the slot of a dead one
      else if (m.scale === scale) living++;
    }
    if (living >= SPAWN_LIMIT) return null;
    const distance = this.tuning.enemySpawnDistance + BASE_RADIUS * scale;
    if (!spawnAhead(player.position, yaw, distance, scale, this.members, _to)) return null;
    const m = new Mannequin(index, _to.x, _to.z, scale, this.spawned++);
    m.roams = true;
    m.facingYaw = Math.atan2(_to.x - player.position.x, _to.z - player.position.z);
    this.grid(scale);
    this.members[index] = m;
    this.combat.add(m);
    this.alive++;
    return m;
  }

  /** The separation grid for one size, created on first use. */
  private grid(scale: number): Int32Array {
    for (const grid of this.grids) if (grid.scale === scale) return grid.head;
    const head = new Int32Array(STRIDE * STRIDE).fill(-1);
    this.grids.push({ scale, head });
    return head;
  }

  private insert(m: Mannequin, head: Int32Array): void {
    const key = cell(m.previous.x, m.previous.z, m.scale);
    m.next = head[key];
    head[key] = m.index;
  }

  tick(dt: number, player: Combatant): void {
    if (!this.alive) return;
    this.untilAttack -= dt;
    this.untilSweep -= dt;
    this.frame++;
    const playerZone = zoneAt(player.position);
    // Build the grid before moving anyone. Use previous positions for symmetric separation.
    for (const m of this.members) {
      if (m.retired) continue;
      // Defer unregistering until area hits and periodic effects have finished iterating.
      if (m.defeated) {
        this.combat.remove(m);
        m.retired = true;
        m.tether = m.reel = null;
        m.velocity.set(0, 0, 0);
        this.alive--;
        continue;
      }
      m.previous.copy(m.position);
      this.insert(m, this.grid(m.scale));
    }
    for (let i = 0; i < this.members.length; i++) {
      const m = this.members[(i + this.first) % this.members.length];
      if (m.retired) continue;
      const p = m.position;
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
      } else if (!m.roams && (!canPursue(m.homeZone, playerZone) || !canPursue(m.homeZone, zoneAt(p)))) {
        // Cancel actions before contact checks. External launches and tethers remain physical.
        m.begin('return', 0);
        const distanceSq = (m.post.x - p.x) ** 2 + (m.post.z - p.z) ** 2;
        if (distanceSq < 0.15 ** 2 && m.grounded) {
          if (m.velocity.lengthSq() > 0) m.facingYaw = Math.atan2(m.post.x, m.post.z);
          m.velocity.set(0, 0, 0);
          continue;
        }
        approach(p, m.post, m.direction, m.radius - BASE_RADIUS);
        const speed = Math.min(this.tuning.enemySpeed * (1 - effects.slow), Math.sqrt(distanceSq) / dt);
        m.velocity.x = m.direction.x * speed;
        m.velocity.z = m.direction.z * speed;
        m.facingYaw = Math.atan2(-m.direction.x, -m.direction.z);
      } else if (onPatrol(m, player.position)) {
        const starting = m.phase !== 'patrol';
        m.begin('patrol', 0);
        // A patrol changes direction slowly. Stagger steering at 15 Hz.
        if (starting || this.frame === 1 || ((this.frame + m.index) & 3) === 0) {
          const route = m.patrol;
          if (starting) route.outbound = false;
          let target = route.outbound ? route.end : m.post;
          if (p.distanceToSquared(target) < 1) {
            route.outbound = !route.outbound;
            target = route.outbound ? route.end : m.post;
          }
          const pace = p.distanceToSquared(m.post) > 22 ** 2 ? this.tuning.enemySpeed : 2.5 + 0.25 * m.scale;
          this.walk(m, target, Math.min(2 * p.distanceTo(target), pace), 0, 2, effects.slow);
        }
      } else {
        const resumed = m.phase === 'return' || m.phase === 'patrol';
        const d2 = p.distanceToSquared(player.position) / (m.scale ** 2);
        const level = detail(d2);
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
        else if (m.phase !== 'jump' && m.phase !== 'vault' && (resumed || this.frame === 1 || ((this.frame + m.index) & ((1 << level) - 1)) === 0)) {
          this.steer(m, player, level, effects.slow);
        }
      }
      m.move(dt, this.tuning);
      // Dodges, separation, and committed jumps must also obey the home boundary.
      // A fighter can still knock an enemy out, and it can walk back from there.
      if (!interrupted && !m.roams && m.phase !== 'return' && !canPursue(m.homeZone, zoneAt(p))) {
        p.x = m.previous.x;
        p.z = m.previous.z;
        m.velocity.x = m.velocity.z = 0;
      }
    }
    for (const m of this.members) {
      if (!m.retired) this.grid(m.scale)[cell(m.previous.x, m.previous.z, m.scale)] = -1;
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
    const p = m.previous;
    const side = m.index % 2 ? 1 : -1;
    const distance = Math.sqrt(p.distanceToSquared(player.position));
    const standoff = (m.giant ? 0.89 : 1.15) * m.scale;
    let forward = Math.min(this.tuning.enemySpeed, (distance - standoff) * 2.1);
    let strafe = 0;
    if (m.phase === 'circle') { forward = (distance - 2 * m.scale) * 2; strafe = 3 * side; }
    if (m.phase === 'dodge') { forward = -2; strafe = 6 * side; }
    this.walk(m, player.position, forward, strafe, level, slow);
  }

  private walk(m: Mannequin, target: Vector3, forward: number, strafe: number, level: number, slow: number): void {
    const p = m.previous, dir = m.direction;
    approach(p, target, dir, m.radius - BASE_RADIUS);
    m.facingYaw = Math.atan2(-dir.x, -dir.z);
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
