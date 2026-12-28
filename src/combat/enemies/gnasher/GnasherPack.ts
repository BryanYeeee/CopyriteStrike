// The Gnasher pack: closes in on every side, takes turns pouncing, piles on, and dies loudly
// (docs/gnashers.md). Sim only.
import { Vector3 } from 'three';
import type { EventBus } from '../../../core/EventBus';
import type { GameEvents } from '../../../core/events';
import type { CombatWorld } from '../../CombatWorld';
import type { CombatTuning } from '../../tuning';
import type { Combatant, HitSpec } from '../../types';
import { clearSpawn } from '../arenaFloor';
import { Gnasher } from './Gnasher';
import { type Breaker, BREAKER_LIMIT } from './giant/Breaker';
import { BLOOD_COST, BloodSpawn } from './giant/BloodSpawn';
import { Hunt, SPACING } from './Hunt';
import { PackContext } from './PackContext';
import { PackGrid } from './PackGrid';
import { Pounce } from './Pounce';
import { Souls } from './Souls';
import type { GnasherTuning } from './tuning';

/** Living Gnashers, and bodies in all (the dead stay a moment). Sizes the render batches. */
export const GNASHER_LIMIT = 4000;
export const GNASHER_BODIES = 4400;

/** The climb out of the sand; the view raises it over the last of the phase. */
export const EMERGE = 0.55;
const RISE = 0.32;
const TAU = Math.PI * 2;
/** Bearings this far apart never line up, so any number spread evenly. */
const GOLDEN = Math.PI * (3 - Math.sqrt(5));
/** Sand each one comes up through at size 1 (m²). */
const PLOT = 3.6;

const _goal = new Vector3(), _dir = new Vector3(), _along = new Vector3();

export class GnasherPack {
  readonly members: Gnasher[] = [];
  readonly souls = new Souls();
  readonly blood: BloodSpawn;
  alive = 0;
  private readonly pack: PackContext;
  private readonly grid = new PackGrid(GNASHER_BODIES);
  private readonly afoot: Hunt;
  private readonly attack: Pounce;
  private readonly freeBodies = Array.from({ length: GNASHER_BODIES }, (_, i) => GNASHER_BODIES - 1 - i);
  private readonly spec: HitSpec = { damage: 0, baseKnockback: 0, knockbackGrowth: 0, launchAngle: 25 };
  private serial = 0;
  private time = 0;
  private kills = 0;
  private dodged = false;

  constructor(
    private readonly combat: CombatWorld,
    private readonly events: EventBus<GameEvents>,
    private readonly tuning: GnasherTuning,
    private readonly combatTuning: CombatTuning,
    private readonly random: () => number,
  ) {
    this.pack = new PackContext(combat, events, tuning, combatTuning, random);
    this.blood = new BloodSpawn(this.pack);
    this.afoot = new Hunt(this.pack, this.grid);
    this.attack = new Pounce(this.pack);
    const dodge = (): void => void (this.dodged = true);
    events.on('movement:rollStarted', dodge);
    events.on('movement:airRolled', dodge);
    events.on('movement:airJumped', dodge);
  }

  /** Bodies on the player right now. */
  get pile(): number {
    return this.attack.pile;
  }

  /** A pack claws out of the sand all round the player. */
  spawn(player: Combatant, count = BLOOD_COST * BREAKER_LIMIT): void {
    const start = this.random() * TAU;
    for (let i = 0; i < count && this.alive < GNASHER_LIMIT && this.freeBodies.length; i++) {
      const bearing = start + i * GOLDEN + (this.random() - 0.5) * 0.3;
      const radius = Math.sqrt(this.tuning.spawnRadius ** 2 + (i * PLOT * this.tuning.size ** 2) / Math.PI);
      if (!this.findSand(player.position, bearing, radius, _goal)) return;
      const g = new Gnasher(`gnasher-${++this.serial}`, this.freeBodies.pop()!, this.random(), this.tuning);
      g.position.copy(_goal);
      g.previous.copy(_goal);
      g.bearing = bearing;
      g.facingYaw = g.previousYaw = Math.atan2(_goal.x - player.position.x, _goal.z - player.position.z);
      g.begin('emerge', EMERGE + this.random() * 0.6);
      g.cooldown = 0.3 + this.random() * 0.8;
      this.members.push(g);
      this.combat.add(g);
      this.alive++;
    }
  }

  clear(): void {
    for (let i = this.members.length - 1; i >= 0; i--) {
      const g = this.members[i];
      if (g.phase !== 'dead') this.combat.remove(g);
      this.freeBodies.push(g.body);
    }
    this.members.length = this.alive = 0;
    this.attack.clear();
    this.souls.clear();
    this.blood.clear();
  }

  tick(dt: number, player: Combatant, cameraYaw = player.facingYaw): void {
    this.pack.player = player;
    this.time += dt;
    this.attack.tick(dt);
    this.souls.tick(dt, player.position, this.collect);
    if (this.members.length) {
      for (const g of this.members) {
        g.previous.copy(g.position);
        g.previousYaw = g.facingYaw;
        g.previousSpin = g.spin;
      }
      this.attack.shake(this.members, this.dodged);
      this.grid.fill(this.members, SPACING * this.tuning.size);
      this.afoot.muster(this.members);
      for (const g of this.members) this.step(g, dt);
      this.bowl(this.members, 1.1 * this.tuning.size);
      this.bowl(this.blood.breakers, 5);
      this.bowl(this.blood.corpses, 5);
      this.grid.empty();
      this.attack.pounce(this.members);
      this.bury();
      this.attack.weighDown(this.members);
    }
    this.blood.tick(dt, player, cameraYaw);
    this.dodged = false;
  }

  private readonly collect = (at: Vector3): void => {
    this.combat.heal(this.pack.player, this.tuning.soulHeal, this.pack.player.id);
    this.pack.show('soul', at, 0, 0, 0, 0);
  };

  private findSand(from: Vector3, bearing: number, radius: number, out: Vector3): boolean {
    // Farther rings reach the arena from the gate tunnel.
    for (let i = 0; i < 90; i++) {
      const r = radius * (0.9 + 0.2 * this.random()) + Math.max(0, i - 6);
      const a = bearing + (i ? (this.random() - 0.5) * Math.min(TAU, i * 0.4) : 0);
      out.set(from.x + Math.sin(a) * r, 0, from.z + Math.cos(a) * r);
      if (clearSpawn(out.x, out.z, 0.2 * this.tuning.size)) return true;
    }
    return false;
  }

  private step(g: Gnasher, dt: number): void {
    g.sinceHit += dt;
    if (g.percent > g.felt) {
      g.felt = g.percent;
      g.sinceHit = 0;
    }
    if (g.defeated && g.phase !== 'dead') this.die(g);
    this.attack.release(g);
    const effects = this.combat.effectsFor(g.id);
    if (g.hitstop > 0) {
      g.hitstop = Math.max(0, g.hitstop - dt);
      return;
    }
    if (effects.root > 0) {
      g.velocity.set(0, 0, 0);
      if (g.phase !== 'stun') g.begin('stun', 0.1);
      return;
    }
    if ((g.reel || g.tether) && !g.flying) g.begin('stun', 0.1);
    g.clock += dt;
    g.remaining -= dt;
    g.cooldown -= dt;
    switch (g.phase) {
      case 'emerge':
        if (g.remaining <= EMERGE && g.remaining + dt > EMERGE) this.pack.show('emerge', g.position, 0, 1, 0, 6);
        if (g.remaining <= 0) g.begin('hunt');
        break;
      case 'hunt': this.afoot.hunt(g, dt, effects.slow, this.time); break;
      case 'crouch':
        this.afoot.brake(g, 60, dt);
        this.afoot.face(g, this.pack.player.position, dt);
        if (g.remaining <= 0) this.attack.leap(g);
        break;
      case 'leap': this.attack.soar(g, dt); break;
      case 'cling': this.attack.cling(g, dt); break;
      case 'skid':
        this.afoot.brake(g, 38, dt);
        if (g.remaining <= 0) g.begin('hunt');
        break;
      case 'rise':
        g.roll(dt);
        if (g.remaining <= 0) {
          g.spin = g.previousSpin = 0;
          g.begin('hunt');
        }
        break;
      default: this.tumble(g, dt);
    }
  }

  private tumble(g: Gnasher, dt: number): void {
    const struck = g.fly(dt, this.combatTuning);
    g.roll(dt);
    if (struck > 6) this.pack.show('slam', g.position, g.velocity.x, 0, g.velocity.z, struck);
    if (g.phase === 'stun' && g.grounded && !g.reel && !g.tether
      && g.remaining <= 0 && Math.hypot(g.velocity.x, g.velocity.z) < 2) {
      g.velocity.set(0, 0, 0);
      g.bowledBy = '';
      g.begin('rise', RISE);
      g.cooldown = Math.max(g.cooldown, 0.4 + 0.6 * this.random());
    }
  }

  /** Flying bodies knock down whoever they hit. */
  private bowl(bodies: readonly (Gnasher | Breaker)[], reach: number): void {
    const t = this.tuning;
    for (const g of bodies) {
      if (!g.flying || g.reel || g.hitstop > 0 || g.position.y > 1.6 * t.size) continue;
      const speed = Math.hypot(g.velocity.x, g.velocity.z);
      if (speed < t.bowlSpeed || g.chain >= t.bowlChain) continue;
      const p = g.position;
      for (const q of this.grid.gather(p, reach)) {
        if (q === g || q.flying || q.phase === 'emerge' || q.bowledBy === g.id || q.defeated) continue;
        if (p.distanceToSquared(q.position) > reach ** 2) continue;
        q.bowledBy = g.id;
        this.spec.damage = t.bowlDamage;
        this.spec.fixedLaunch = speed * t.bowlShare;
        // Scattered to its own side of the body's path, like pins.
        _dir.copy(q.position).sub(p).setY(0).normalize()
          .addScaledVector(_along.copy(g.velocity).setY(0), 1.4 / speed).normalize();
        _goal.copy(q.position).y += q.height / 2;
        this.combat.dealHit(q, this.spec, _dir, g.id, 'gnasher.bowl', _goal);
        q.chain = g.chain + 1;
        g.velocity.x *= 0.85;
        g.velocity.z *= 0.85;
      }
    }
  }

  private die(g: Gnasher): void {
    this.combat.remove(g);
    this.alive--;
    g.reel = g.tether = null;
    const v = g.velocity;
    if (!g.flying || Math.hypot(v.x, v.z) < 1) {
      // Killed without a shove (a burn, a beam): thrown back from the player.
      _dir.copy(g.position).sub(this.pack.player.position).setY(0).normalize();
      v.copy(_dir).multiplyScalar(this.tuning.killKnockback * 0.6).setY(this.tuning.knockPop * 1.4);
      g.grounded = false;
      g.tumble();
    }
    g.begin('dead', this.tuning.corpseTime * (0.8 + 0.4 * this.random()));
    this.kills++;
    this.pack.show('kill', g.position, v.x, v.y, v.z, v.length());
  }

  /** Bursts the bodies whose time is up. */
  private bury(): void {
    for (let i = this.members.length - 1; i >= 0; i--) {
      const g = this.members[i];
      if (g.phase !== 'dead' || g.remaining > 0) continue;
      this.pack.show('pop', g.position, g.velocity.x, 0, g.velocity.z, 7);
      this.blood.drop(g.position);
      this.souls.drop(g.position.x, g.position.y + 0.6, g.position.z, g.velocity.x * 0.3, g.velocity.z * 0.3);
      this.freeBodies.push(g.body);
      this.members[i] = this.members[this.members.length - 1];
      this.members.pop();
    }
    if (this.kills) this.events.emit('gnasher:kills', { count: this.kills });
    this.kills = 0;
  }
}
