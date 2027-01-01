// Rattlesnake Jake (docs/rattlesnake-jake.md): bursts out of the sand, slithers among the columns,
// charges, and shells the player from his tail. His head is shielded until every ammunition belt is
// broken, and then he loses his temper. Sim only.
import { Vector3 } from 'three';
import type { EventBus } from '../../../core/EventBus';
import type { GameEvents } from '../../../core/events';
import { clamp, damp } from '../../../core/math';
import type { PhysicsWorld } from '../../../physics/PhysicsWorld';
import type { CombatWorld } from '../../CombatWorld';
import type { Combatant } from '../../types';
import { BELTS, GUN, GUN_RADIUS, HEAD, LENGTH, STALK } from './anatomy';
import { Bite } from './Bite';
import { Crawl } from './Crawl';
import { Hide } from './Hide';
import { RattlesnakeJakePart } from './RattlesnakeJakePart';
import { Shells } from './Shells';
import { Spine } from './Spine';
import { TailGun } from './TailGun';
import type { RattlesnakeJakeTuning } from './tuning';

export type RattlesnakeJakePhase = 'erupt' | 'slither' | 'stalk' | 'warn' | 'rush' | 'recover' | 'stunned' | 'enrage' | 'dead';
type Moment = GameEvents['jake:moment']['kind'];

/** A rush starts from at least this far off (m), and carries on this far past the player. */
const NEAR = 42, PAST = 40;
/** He can swing his head round this far while he warns (rad), and takes no longer over it than this (s). */
const SWING = 2.3, SWUNG = 2.4;
/** The end of a rush that has to be clear of columns (m), and what he settles for in a rage. */
const STRETCH = 58, RECKLESS = 34;
/** How long the body takes to burst from tail to head once he is dead (s). */
export const DYING = 3.4;
/** How far back from its tip the raised tail can be hit (m). */
const POST = STALK * 0.35;
/** While he changes: when the surge from his head reaches the gun (share of the time), and how often it shows (m). */
const ARMED = 0.62, SURGE = 12;
const _at = new Vector3();

export class RattlesnakeJake {
  readonly spine = new Spine();
  readonly head = new RattlesnakeJakePart('jake-head', 'Rattlesnake Jake', (at) => this.block('block', at));
  readonly belts = BELTS.map((_, i) => new RattlesnakeJakePart(`jake-belt-${i}`, 'Ammunition belt'));
  readonly tail = new RattlesnakeJakePart('jake-gun', 'Tail gun', (at) => this.block('clang', at));
  readonly shells: Shells;
  readonly gun: TailGun;
  phase: RattlesnakeJakePhase = 'erupt';
  alive = false;
  /** Seconds in this phase. */
  time = 0;
  /** How wide his mouth is, 0–1. */
  gape = 0;
  beltsLeft = BELTS.length;
  /** How far he has changed into what he is once the belts are gone, 0–1. */
  change = 0;
  /** What he has his eyes on. */
  readonly watched = new Vector3();
  private readonly parts = [...this.belts, this.tail, this.head];
  private readonly bar = { name: 'Rattlesnake Jake', belts: BELTS.map(() => 1), head: 1, gun: 1, shielded: true, changing: false, enraged: false };
  private untilRush = 0;
  private stun = 0;
  private crashed = false;
  private surged = 0;
  private sinceBlock = 1;
  private sinceDust = 0;
  private burst = 0;
  private readonly crawl: Crawl;
  private readonly hide: Hide;
  private readonly bite: Bite;

  constructor(
    private readonly combat: CombatWorld,
    private readonly events: EventBus<GameEvents>,
    physics: PhysicsWorld,
    private readonly tuning: RattlesnakeJakeTuning,
    private readonly random: () => number,
  ) {
    this.crawl = new Crawl(this.spine, tuning, random);
    this.hide = new Hide(physics, this.spine);
    this.shells = new Shells(physics, combat, tuning, this.tail.id, ({ x, y, z }, homing) => {
      this.tell('blast', x, y, z, Number(homing));
      events.emit('combat:explosion', { x, y, z, radius: tuning.blastRadius, lightColor: homing ? 0xff5a1e : 0xff8a2a });
    }, ({ x, y, z }) => this.tell('loose', x, y, z));
    this.bite = new Bite(combat, this.spine, tuning, this.head.id, ({ x, y, z }) => this.tell('bite', x, y, z));
    this.gun = new TailGun(this.spine, this.shells, tuning, (kind, { x, y, z }) => this.tell(kind, x, y, z, Number(this.enraged)));
  }

  /** What is left of him once he starts to burst (m behind the head). */
  get end(): number { return this.phase === 'dead' ? LENGTH * (1 - clamp(this.time / DYING, 0, 1)) : LENGTH; }
  get enraged(): boolean { return this.beltsLeft === 0; }
  /** How far down him the surge has got while he changes (m behind the head). */
  get surge(): number { return (this.change / ARMED) * LENGTH; }
  /** The gun has become a rocket launcher. */
  get armed(): boolean { return this.change >= ARMED && !this.gun.broken; }
  get speed(): number { return this.crawl.speed; }
  /** The player is standing on him. */
  get ridden(): boolean { return this.hide.ridden; }

  /** For his bar in the HUD. */
  status(): Readonly<typeof this.bar> | null {
    if (!this.alive) return null;
    const { bar, belts } = this;
    for (let i = 0; i < belts.length; i++) bar.belts[i] = belts[i]!.left;
    bar.head = this.head.left;
    bar.gun = this.gun.broken ? 0 : this.tail.left;
    bar.shielded = this.head.shielded;
    bar.changing = this.phase === 'stunned' || this.phase === 'enrage';
    bar.enraged = this.change >= 1;
    return bar;
  }

  /** Bursts out of the sand across the arena from `player`. */
  spawn(player: Combatant): void {
    if (this.alive) return;
    this.alive = true;
    this.spine.girth = this.tuning.girth;
    this.crawl.start(player);
    this.gun.reset();
    this.shells.clear();
    this.beltsLeft = BELTS.length;
    this.change = this.surged = 0;
    this.untilRush = this.tuning.rushEvery;
    this.gape = 1;
    this.crashed = false;
    Object.assign(this.spine.now, { travelled: this.spine.trail.travelled, rear: 0, wave: 0, ripple: 0 });
    this.spine.remember();
    this.setHealth();
    for (const part of this.parts) {
      part.mend();
      this.combat.add(part);
    }
    this.head.shielded = this.tail.shielded = true;
    this.watched.copy(player.position);
    this.begin('erupt');
    this.placeParts();
    this.tell('erupt', this.crawl.x, 0, this.crawl.z);
  }

  clear(): void {
    if (!this.alive) return;
    this.alive = false;
    for (const part of this.parts) this.combat.remove(part);
    this.shells.clear();
    this.hide.clear();
  }

  /** `move` shifts the player, stopping at walls. */
  tick(dt: number, player: Combatant, giant: boolean, move: (delta: Vector3) => void): void {
    if (!this.alive) return;
    this.spine.remember();
    this.spine.girth = this.tuning.girth;
    this.time += dt;
    this.sinceBlock += dt;
    this.bite.wait -= dt;
    this.watched.copy(player.position).y += player.height * 0.6;
    this.crawl.weave.setGiant(giant);
    this.checkParts(dt);
    this.think(dt, player);
    this.move(dt, player);
    this.spine.trail.settle(dt);
    const { phase } = this;
    this.gun.tick(dt, player, this.enraged, phase === 'erupt' || phase === 'stunned' || phase === 'enrage' || phase === 'dead');
    this.shells.tick(dt, player);
    this.placeParts();
    if (phase === 'dead') this.fallApart();
    else if (this.crawl.speed >= 3 && phase !== 'stunned' && phase !== 'enrage' && (phase === 'rush' || !this.hide.ridden)) {
      // His own rider is safe from everything but the fangs.
      this.bite.tryHit(player, phase === 'rush');
    }
    if (!this.alive) return;
    this.hide.lay(player, this.end);
    this.hide.touch(dt, player, this.end, move);
    this.kickUpSand(dt);
  }

  private begin(phase: RattlesnakeJakePhase): void {
    this.phase = phase;
    this.time = 0;
  }

  private tell(kind: Moment, x: number, y: number, z: number, index = 0): void {
    this.events.emit('jake:moment', { kind, x, y, z, index });
  }

  private block(kind: 'block' | 'clang', at: Vector3): void {
    if (this.sinceBlock < 0.12) return;
    this.sinceBlock = 0;
    this.tell(kind, at.x, at.y, at.z);
  }

  private setHealth(): void {
    const t = this.tuning;
    this.head.health = t.headHealth;
    this.tail.health = t.gunHealth;
    for (const belt of this.belts) belt.health = t.beltHealth;
  }

  private checkParts(dt: number): void {
    this.setHealth();
    for (const part of this.parts) part.tick(dt);
    this.belts.forEach((belt, i) => {
      if (!belt.defeated || this.combat.get(belt.id) !== belt) return;
      this.combat.remove(belt);
      this.beltsLeft--;
      this.tell('belt', belt.position.x, belt.position.y + belt.radius, belt.position.z, i);
      if (!this.beltsLeft) this.lowerShield();
    });
    if (this.phase === 'dead') return;
    if (this.tail.defeated && !this.gun.broken) {
      this.gun.broken = true;
      this.combat.remove(this.tail);
      this.spine.at(LENGTH, _at);
      this.tell('gun', _at.x, _at.y, _at.z);
    }
    if (!this.head.defeated) return;
    for (const part of this.parts) this.combat.remove(part);
    this.begin('dead');
    this.burst = LENGTH;
    this.spine.at(0, _at);
    this.tell('death', _at.x, _at.y, _at.z);
  }

  /** The last belt is gone: his head and his gun can be hurt, once he has reeled from it. */
  private lowerShield(): void {
    this.head.shielded = this.tail.shielded = false;
    this.stun = this.tuning.staggerTime;
    this.begin('stunned');
    this.spine.at(0, _at);
    this.tell('aura', _at.x, _at.y, _at.z);
  }

  private get rushGap(): number {
    return this.tuning.rushEvery * (this.enraged ? this.tuning.rageRush : 1) * (0.75 + 0.5 * this.random());
  }

  /** Decides what to do next. */
  private think(dt: number, player: Combatant): void {
    const t = this.tuning, { crawl } = this;
    const distance = crawl.distance(player);
    switch (this.phase) {
      case 'erupt':
        if (crawl.pitch <= 0 && crawl.lift < 0.4) this.begin('slither');
        break;
      case 'slither':
        this.untilRush -= dt;
        if (this.untilRush <= 0) this.begin('stalk');
        break;
      case 'stalk':
        // Too near for a run-up: he swings out first, then comes round.
        if (distance > NEAR * 1.5) crawl.closing = true;
        else if (distance < NEAR) crawl.closing = false;
        // He waits for a clear run, but not for ever.
        if (distance > NEAR && crawl.off(player) < (this.enraged ? 3 : SWING)
          && crawl.clear(player, PAST, this.enraged ? RECKLESS : STRETCH)) {
          this.begin('warn');
          this.spine.at(0, _at);
          this.tell('warn', _at.x, _at.y, _at.z);
        } else if (this.time > (this.enraged ? 7 : 12)) {
          this.untilRush = this.enraged ? 0.8 : 2;
          this.begin('slither');
        }
        break;
      case 'warn':
        if (this.time < t.warnTime * (this.enraged ? 0.75 : 1) || (crawl.off(player) > 0.3 && this.time < SWUNG)) break;
        this.begin('rush');
        crawl.locked = false;
        crawl.run = distance + PAST;
        this.tell('rush', crawl.x, 0, crawl.z);
        break;
      case 'rush':
        if (crawl.run <= 0) this.rest(0.8);
        break;
      case 'stunned':
        if (this.time < this.stun) break;
        this.begin('enrage');
        this.spine.at(0, _at);
        this.tell('wake', _at.x, _at.y, _at.z);
        break;
      case 'enrage':
        this.transform();
        break;
      case 'recover':
        if (this.time < this.stun) break;
        this.untilRush = this.rushGap;
        this.begin('slither');
        break;
      case 'dead':
    }
  }

  /** A surge runs from his head down to the gun and remakes it; then he roars, and charges. */
  private transform(): void {
    const was = this.armed;
    this.change = clamp(this.time / this.tuning.rageTime, 0, 1);
    while (this.surged < Math.min(this.surge, LENGTH)) {
      this.surged += SURGE;
      this.spine.at(Math.min(this.surged, LENGTH), _at);
      this.tell('surge', _at.x, _at.y, _at.z, this.spine.radius(this.surged));
    }
    if (this.armed && !was) {
      this.gun.muzzle(_at);
      this.tell('armed', _at.x, _at.y, _at.z);
    }
    if (this.change < 1) return;
    this.untilRush = 0.6;
    this.spine.at(0, _at);
    this.tell('rage', _at.x, _at.y, _at.z);
    this.begin('slither');
  }

  private rest(seconds: number): void {
    this.stun = seconds;
    this.crashed = false;
    this.begin('recover');
  }

  /** Moves the head; the body follows. */
  private move(dt: number, player: Combatant): void {
    const { phase, spine, crawl, tuning } = this;
    // Only his belts going off ever stops him dead.
    const pace = phase === 'stunned' || phase === 'enrage' || phase === 'dead' ? 0 : phase === 'warn' ? 0.7
      : phase === 'recover' ? (this.crashed ? 0.5 : 0.95) : 1;
    if (crawl.step(dt, phase, pace, this.enraged ? tuning.rageSpeed : 1, player)) {
      this.rest(tuning.crashTime);
      this.crashed = true;
      this.tell('crash', crawl.x - Math.sin(crawl.yaw) * HEAD, 5, crawl.z - Math.cos(crawl.yaw) * HEAD);
    }
    const rear = phase === 'enrage' ? 1.15 : phase === 'warn' ? 0.85 : phase === 'rush' ? crawl.lunge(player) : phase === 'stunned' || phase === 'dead' ? 0.28
      : phase === 'stalk' ? (this.enraged ? 0.55 : 0.44) : this.enraged ? 0.46 : 0.38;
    spine.now.rear = damp(spine.now.rear, rear, phase === 'warn' || phase === 'enrage' ? 4 : phase === 'rush' ? 8 : 2.5, dt);
    const gape = phase === 'enrage' ? clamp(this.change * 5 - 0.4, 0.1, 1) : phase === 'warn' || phase === 'erupt' ? 1 : phase === 'rush' ? (this.bite.wait > 0 ? 0.05 : 1)
      : phase === 'stunned' ? 0.15 : phase === 'dead' ? 0.8 : phase === 'stalk' ? (this.enraged ? 0.5 : 0) : this.enraged ? 0.3 : 0;
    this.gape = damp(this.gape, gape, phase === 'rush' ? 24 : 7, dt);
  }

  private placeParts(): void {
    const { spine } = this, { yaw } = this.crawl, { girth } = spine;
    this.belts.forEach((belt, i) => {
      spine.at(BELTS[i]!, _at);
      belt.place(_at.x, _at.y, _at.z, spine.radius(BELTS[i]!) * 1.3, yaw);
    });
    spine.at(0, _at);
    this.head.place(_at.x, _at.y, _at.z, HEAD * girth * (this.head.shielded ? 1.25 : 0.9), yaw, Math.min(0, _at.y));
    // The whole raised tail counts, so it can be reached from the sand.
    spine.at(LENGTH - POST, _at);
    const { x, z, y } = _at;
    spine.at(LENGTH, _at);
    const top = _at.y + this.gun.way.y * GUN * girth * 0.5;
    this.tail.place((x + _at.x) / 2, Math.max(y, top), (z + _at.z) / 2, GUN_RADIUS * girth * 1.8, yaw, y > 0 ? 0 : y);
  }

  /** Bursts from the tail up. */
  private fallApart(): void {
    while (this.burst > this.end) {
      this.burst -= 9;
      this.spine.at(Math.max(0, this.burst), _at);
      this.tell('burst', _at.x, Math.max(0.5, _at.y), _at.z, this.spine.radius(Math.max(0, this.burst)));
    }
    if (this.time < DYING) return;
    this.clear();
    this.tell('gone', _at.x, _at.y, _at.z);
  }

  private kickUpSand(dt: number): void {
    const { speed, lift, x, z } = this.crawl;
    this.sinceDust += dt * speed;
    if (this.sinceDust < 9 || lift > 2 || this.phase === 'erupt') return;
    this.sinceDust = 0;
    this.tell('sand', x, 0.2, z, speed);
  }
}
