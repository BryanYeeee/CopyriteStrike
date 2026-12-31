// The Basilisk (docs/basilisk.md): bursts out of the sand, weaves among the columns, and every so
// often charges with its fangs open. Its head is shielded until every armour ring is broken. Sim only.
import { Vector3 } from 'three';
import type { EventBus } from '../../../core/EventBus';
import type { GameEvents } from '../../../core/events';
import { clamp, damp } from '../../../core/math';
import type { PhysicsWorld } from '../../../physics/PhysicsWorld';
import type { CombatWorld } from '../../CombatWorld';
import type { Combatant, HitSpec } from '../../types';
import { HEAD, LENGTH, RINGS } from './anatomy';
import { BasiliskPart } from './BasiliskPart';
import { Crawl } from './Crawl';
import { Hide } from './Hide';
import { Spine } from './Spine';
import { TailBlade } from './TailBlade';
import type { BasiliskTuning } from './tuning';

export type BasiliskPhase = 'erupt' | 'slither' | 'stalk' | 'warn' | 'rush' | 'recover' | 'stunned' | 'dead';
type Moment = GameEvents['basilisk:moment']['kind'];

/** A rush starts from between these distances (m). */
const NEAR = 40, FAR = 175;
/** How long the body takes to burst from tail to head once it is dead (s). */
export const DYING = 3.4;
const _head = new Vector3(), _way = new Vector3(), _at = new Vector3(), _dir = new Vector3();

export class Basilisk {
  readonly spine = new Spine();
  readonly blade: TailBlade;
  readonly head = new BasiliskPart('basilisk-head', 'Basilisk', (at) => this.block(at));
  readonly rings = RINGS.map((_, i) => new BasiliskPart(`basilisk-ring-${i}`, 'Basilisk ring'));
  phase: BasiliskPhase = 'erupt';
  alive = false;
  /** Seconds in this phase. */
  time = 0;
  /** How wide its mouth is, 0–1. */
  gape = 0;
  ringsLeft = RINGS.length;
  private readonly bar = { name: 'Basilisk', rings: RINGS.map(() => 1), head: 1, shielded: true };
  private untilRush = 0;
  private stun = 0;
  private crashed = false;
  private bitten = 0;
  private sinceBlock = 1;
  private sinceDust = 0;
  private burst = 0;
  private readonly crawl: Crawl;
  private readonly hide: Hide;
  private readonly bite: HitSpec = { damage: 0, baseKnockback: 0, knockbackGrowth: 8, launchAngle: 40 };

  constructor(
    private readonly combat: CombatWorld,
    private readonly events: EventBus<GameEvents>,
    physics: PhysicsWorld,
    private readonly tuning: BasiliskTuning,
    private readonly random: () => number,
  ) {
    this.crawl = new Crawl(this.spine, tuning, random);
    this.blade = new TailBlade(this.spine, tuning);
    this.hide = new Hide(physics, this.spine);
  }

  /** What is left of it once it starts to burst (m behind the head). */
  get end(): number { return this.phase === 'dead' ? LENGTH * (1 - clamp(this.time / DYING, 0, 1)) : LENGTH; }
  get exposed(): boolean { return this.ringsLeft === 0; }

  /** For its bar in the HUD. */
  status(): Readonly<typeof this.bar> | null {
    if (!this.alive) return null;
    const { bar, head } = this;
    this.rings.forEach((ring, i) => { bar.rings[i] = Math.max(0, 1 - ring.percent / ring.health); });
    bar.head = Math.max(0, 1 - head.percent / head.health);
    bar.shielded = head.shielded;
    return bar;
  }

  /** Bursts out of the sand across the arena from `player`. */
  spawn(player: Combatant): void {
    if (this.alive) return;
    this.alive = true;
    this.spine.girth = this.tuning.girth;
    this.crawl.start(player);
    this.ringsLeft = RINGS.length;
    this.untilRush = this.tuning.rushEvery;
    this.gape = 1;
    Object.assign(this.spine.now, { travelled: this.spine.trail.travelled, rear: 0, lash: 0 });
    this.spine.remember();
    for (const part of [...this.rings, this.head]) {
      part.percent = 0;
      part.sinceHit = Infinity;
      part.tick(0);
      part.sinceHit = Infinity;
      this.combat.add(part);
    }
    this.head.shielded = true;
    this.begin('erupt');
    this.placeParts();
    this.tell('erupt', this.crawl.x, 0, this.crawl.z);
  }

  clear(): void {
    if (!this.alive) return;
    this.alive = false;
    for (const part of [...this.rings, this.head]) this.combat.remove(part);
    this.hide.clear();
  }

  /** `move` shifts the player, stopping at walls. */
  tick(dt: number, player: Combatant, giant: boolean, move: (delta: Vector3) => void): void {
    if (!this.alive) return;
    this.spine.remember();
    this.spine.girth = this.tuning.girth;
    this.time += dt;
    this.sinceBlock += dt;
    this.bitten -= dt;
    this.crawl.weave.setGiant(giant);
    this.checkParts(dt);
    this.think(dt, player);
    this.move(dt, player);
    this.spine.trail.settle(dt);
    this.placeParts();
    if (this.phase === 'dead') this.fallApart();
    else {
      this.blade.tick(dt, player, this.combat, this.head.id);
      this.strike(player);
    }
    if (!this.alive) return;
    this.hide.lay(this.end);
    this.hide.touch(dt, player, this.crawl.speed, this.end, move);
    this.kickUpSand(dt);
  }

  private begin(phase: BasiliskPhase): void {
    this.phase = phase;
    this.time = 0;
  }

  private tell(kind: Moment, x: number, y: number, z: number, index = 0): void {
    this.events.emit('basilisk:moment', { kind, x, y, z, index });
  }

  private block(at: Vector3): void {
    if (this.sinceBlock < 0.12) return;
    this.sinceBlock = 0;
    this.tell('block', at.x, at.y, at.z);
  }

  private checkParts(dt: number): void {
    const t = this.tuning;
    this.head.health = t.headHealth;
    this.head.tick(dt);
    this.rings.forEach((ring, i) => {
      if (this.combat.get(ring.id) !== ring) return;
      ring.health = t.ringHealth;
      ring.tick(dt);
      if (!ring.defeated) return;
      this.combat.remove(ring);
      this.ringsLeft--;
      this.tell('ring', ring.position.x, ring.position.y + ring.radius, ring.position.z, i);
      if (this.ringsLeft) return;
      this.head.shielded = false;
      this.stun = t.staggerTime;
      this.begin('stunned');
      this.spine.at(0, _at);
      this.tell('aura', _at.x, _at.y, _at.z);
    });
    if (!this.head.defeated || this.phase === 'dead') return;
    for (const part of [...this.rings, this.head]) this.combat.remove(part);
    this.begin('dead');
    this.burst = LENGTH;
    this.spine.at(0, _at);
    this.tell('death', _at.x, _at.y, _at.z);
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
      case 'stalk': {
        // Too near for a run-up: it swings out first, then comes round.
        if (distance > NEAR * (this.time > 6 ? 1.1 : 1.5)) crawl.closing = true;
        else if (distance < NEAR) crawl.closing = false;
        // It waits for a clear run, but not for ever.
        if (distance > NEAR && distance < FAR && crawl.off(player) < 0.9 && crawl.clear(player, this.time > 6)) {
          this.begin('warn');
          this.spine.at(0, _at);
          this.tell('warn', _at.x, _at.y, _at.z);
        } else if (this.time > 14) {
          this.untilRush = 3;
          this.begin('slither');
        }
        break;
      }
      case 'warn':
        if (this.time < t.warnTime) break;
        this.begin('rush');
        crawl.locked = false;
        crawl.run = distance + 45;
        this.tell('rush', crawl.x, 0, crawl.z);
        break;
      case 'rush':
        if (crawl.run <= 0) this.rest(1.2);
        break;
      case 'recover':
      case 'stunned':
        if (this.time < this.stun) break;
        this.untilRush = t.rushEvery * (0.7 + 0.6 * this.random());
        this.begin('slither');
        break;
      case 'dead':
    }
  }

  private rest(seconds: number): void {
    this.stun = seconds;
    this.crashed = false;
    this.begin('recover');
  }

  /** Moves the head; the body follows. */
  private move(dt: number, player: Combatant): void {
    const { phase, spine, crawl } = this;
    const halted = phase === 'stunned' || phase === 'dead' || (phase === 'recover' && this.crashed);
    if (crawl.step(dt, phase, halted, player)) {
      // Straight into a column, or the wall: it has to collect itself.
      this.rest(this.tuning.crashTime);
      this.crashed = true;
      this.tell('crash', crawl.x - Math.sin(crawl.yaw) * HEAD, 5, crawl.z - Math.cos(crawl.yaw) * HEAD);
    }
    const rear = phase === 'warn' ? 1 : phase === 'rush' ? crawl.lunge(player) : phase === 'stunned' || phase === 'dead' ? -0.12
      : phase === 'recover' ? -0.04 : phase === 'stalk' ? 0.3 : 0.12;
    spine.now.rear = damp(spine.now.rear, rear, phase === 'warn' ? 4 : phase === 'rush' ? 9 : 5, dt);
    const gape = phase === 'warn' || phase === 'erupt' ? 1 : phase === 'rush' ? (this.bitten > 0 ? 0.05 : 1)
      : phase === 'stunned' ? 0.4 : phase === 'dead' ? 0.8 : phase === 'stalk' ? 0.35 : 0.1;
    this.gape = damp(this.gape, gape, phase === 'rush' ? 24 : 7, dt);
  }

  private placeParts(): void {
    const { spine } = this;
    this.rings.forEach((ring, i) => {
      spine.at(RINGS[i]!, _at);
      ring.place(_at.x, _at.y, _at.z, spine.radius(RINGS[i]!) * 1.3, this.crawl.yaw);
    });
    spine.at(0, _at);
    this.head.place(_at.x, _at.y, _at.z, HEAD * spine.girth * (this.head.shielded ? 1.12 : 0.85), this.crawl.yaw);
  }

  /** The bite, or a bump from a head that is only passing by. */
  private strike(player: Combatant): void {
    if (this.bitten > 0 || this.crawl.speed < 3 || this.phase === 'stunned') return;
    const t = this.tuning, rushing = this.phase === 'rush';
    this.spine.at(0, _head);
    this.spine.heading(0, _way);
    const { position: p, radius, height } = player;
    if (rushing) _head.addScaledVector(_way, HEAD * t.girth * 0.55);
    _at.set(p.x, clamp(_head.y, p.y + radius, p.y + height - radius), p.z);
    if (_at.distanceTo(_head) > HEAD * t.girth * 0.74 + radius) return;
    this.bitten = rushing ? 1.4 : 1;
    // Knocked along with a rush, out of the way of anything slower.
    _dir.subVectors(_at, _head).setY(0).normalize().addScaledVector(_way, rushing ? 1.3 : 0.4).setY(0);
    this.bite.damage = rushing ? t.biteDamage : t.nudgeDamage;
    this.bite.baseKnockback = rushing ? t.biteKnockback : 15;
    this.combat.dealHit(player, this.bite, _dir.normalize(), this.head.id, rushing ? 'basilisk.bite' : 'basilisk.bump', _at);
    if (rushing) this.tell('bite', _at.x, _at.y, _at.z);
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
