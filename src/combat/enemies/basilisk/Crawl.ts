// How the head gets about: the zigzag, its turns, climbing over its own coils, and the rush. The
// rest of the body follows where it has been. Sim only.
import { MathUtils } from 'three';
import { angleDelta, clamp, damp, moveToward } from '../../../core/math';
import type { Combatant } from '../../types';
import { BODY, HEAD } from './anatomy';
import type { BasiliskPhase } from './Basilisk';
import type { Spine } from './Spine';
import type { BasiliskTuning } from './tuning';
import { Weave, yawTo } from './Weave';

/** It comes up this steeply (rad), out of an arc this wide (m), this fast (m/s). */
const STEEP = 1.32, ARC = 30, BURST = 34;
/** It squeezes past columns closer than usual in a rush: its body still clears them. */
const SLIM = 0.76;
/** It ducks for the bite from this far off (m). */
const DUCK = 48;

export class Crawl {
  yaw = 0;
  speed = 0;
  x = 0;
  z = 0;
  /** Its belly's height off the sand. */
  lift = 0;
  pitch = 0;
  /** Metres left to run in a rush. */
  run = 0;
  /** Coming round at the player, rather than weaving. */
  closing = false;
  /** Past turning in a rush. */
  locked = false;
  readonly weave: Weave;
  /** Along the zigzag's present bend, how far it swings, to which side, and over how many metres. */
  private bend = 0;
  private width = 0.7;
  private side = 1;
  private reach = 45;
  private swing = 0;
  /** How sharply it is turning (rad/m). */
  private curl = 0;
  private readonly at = { x: 0, z: 0 };

  constructor(private readonly spine: Spine, private readonly tuning: BasiliskTuning, private readonly random: () => number) {
    this.weave = new Weave(random);
  }

  /** Underground across the arena from `player`, pointing up. */
  start({ position: { x, z } }: Combatant): void {
    const from = Math.atan2(x, z) + Math.PI + (this.random() - 0.5) * 0.8;
    const { at, weave } = this;
    weave.reset();
    // Somewhere it can come up without a column in the way of its arch.
    for (let i = 0; i < 24; i++) {
      const angle = from + (i % 2 ? i : -i) * 0.09;
      at.x = Math.sin(angle) * 84;
      at.z = Math.cos(angle) * 76;
      weave.confine(at, 1.2);
      if (weave.open(at.x, at.z, at.x + (x * 0.3 - at.x) * 0.8, at.z + (z * 0.3 - at.z) * 0.8, 1.1)) break;
    }
    this.x = at.x;
    this.z = at.z;
    this.yaw = yawTo(x * 0.3 - at.x, z * 0.3 - at.z);
    this.pitch = STEEP;
    this.lift = -BODY * 2.4;
    this.speed = BURST;
    this.bend = this.run = this.curl = this.swing = 0;
    this.closing = false;
    const flat = Math.cos(STEEP);
    this.spine.trail.bury(this.x, this.z, -Math.sin(this.yaw) * flat, Math.sin(STEEP), -Math.cos(this.yaw) * flat, -this.lift);
  }

  distance({ position }: Combatant): number { return Math.hypot(position.x - this.x, position.z - this.z); }

  /** How far it has to turn to face `target` (rad). */
  off({ position }: Combatant): number {
    return Math.abs(angleDelta(this.yaw, yawTo(position.x - this.x, position.z - this.z)));
  }

  /** Whether it could rush `player` from here. Once it is `impatient` it looks no further than the first stretch. */
  clear(player: Combatant, impatient: boolean): boolean {
    const { x, z } = this, { girth } = this.tuning;
    const distance = this.distance(player), dx = player.position.x - x, dz = player.position.z - z;
    const share = impatient ? Math.min(1, 45 / distance) : 1;
    return this.weave.open(x, z, x + dx * share, z + dz * share, girth * SLIM)
      && (impatient || this.spine.trail.crowding(dx / distance, dz / distance, girth) < 9);
  }

  /** Moves the head. `halted`: it is to stop where it is. Returns whether it ran into something. */
  step(dt: number, phase: BasiliskPhase, halted: boolean, player: Combatant): boolean {
    const t = this.tuning, { spine, at } = this;
    const pace = halted ? 0 : phase === 'erupt' ? BURST : phase === 'warn' ? 7 : phase === 'rush' ? t.rushSpeed
      : phase === 'stalk' ? t.speed * 1.45 : t.speed;
    this.speed = moveToward(this.speed, pace, (phase === 'rush' ? 110 : 46) * dt);
    const ds = this.speed * dt;
    this.run -= ds;

    if (phase !== 'erupt') this.turn(dt, ds, phase, player);
    this.climb(ds, phase === 'erupt');
    const flat = ds * Math.cos(this.pitch);
    this.x -= Math.sin(this.yaw) * flat;
    this.z -= Math.cos(this.yaw) * flat;
    this.lift += ds * Math.sin(this.pitch);
    if (this.lift < 0 && this.pitch < 0) this.lift = this.pitch = 0;

    let crashed = false;
    if (phase !== 'erupt') {
      at.x = this.x;
      at.z = this.z;
      const shoved = this.weave.confine(at, t.girth, phase === 'rush' || phase === 'recover' ? SLIM : 1);
      this.x = at.x;
      this.z = at.z;
      crashed = phase === 'rush' && shoved > ds * 0.35 && ds > 0.3;
      if (crashed) this.speed = 0;
    }
    spine.trail.moveHead(this.x, this.z, this.lift, phase === 'erupt');
    spine.now.travelled = spine.trail.travelled;
    return crashed;
  }

  /** How far to rear, or duck, to bring its jaws down on `player` from over its own coils. */
  lunge(player: Combatant): number {
    if (this.distance(player) > DUCK) return 0.02;
    const { girth } = this.tuning;
    const neck = player.position.y + 5 * girth - this.lift - this.spine.radius(0);
    return clamp((neck / (HEAD * girth) - 0.32) / 1.05, -1.5, 0.3);
  }

  private zigzag(dt: number, ds: number, phase: BasiliskPhase): number {
    const wanted = phase === 'warn' || phase === 'rush' ? 0 : phase === 'stalk' && this.closing ? 0.45
      : phase === 'slither' && this.weave.coiling ? 0.25 : 1;
    this.swing = damp(this.swing, wanted, 1.6, dt);
    this.bend += (ds * Math.PI) / this.reach;
    if (this.bend > Math.PI) {
      // Every bend is its own.
      this.bend -= Math.PI;
      this.side = -this.side;
      this.width = 0.45 + 0.55 * this.random();
      this.reach = 34 + 26 * this.random();
    }
    return MathUtils.degToRad(this.tuning.zigzag) * this.width * this.side * Math.sin(this.bend) * this.swing;
  }

  private turn(dt: number, ds: number, phase: BasiliskPhase, player: Combatant): void {
    const { weave, x, z, spine } = this, { girth, rushCommit } = this.tuning;
    const zigzag = this.zigzag(dt, ds, phase);
    let to = yawTo(player.position.x - x, player.position.z - z), tightest = 19 * girth, give = 0.0055;
    if (phase === 'rush') {
      const distance = this.distance(player);
      this.locked ||= distance < rushCommit && (this.off(player) < 0.07 || distance < 20);
      if (this.locked) {
        this.curl = 0;
        return;
      }
      tightest = 48;
    } else if (phase === 'warn') {
      // Reared up, it can swing its head round on the spot.
      tightest = 9;
      give = 0.05;
    } else {
      if (phase !== 'stalk' || !this.closing) to = weave.course(x, z, this.yaw, girth, dt);
      to = weave.steer(x, z, weave.uncross(spine.trail, to + zigzag, girth, dt), girth);
    }
    // It eases into and out of every bend.
    const bend = clamp(angleDelta(this.yaw, to) / 12, -1 / tightest, 1 / tightest);
    this.curl = moveToward(this.curl, bend, ds * give);
    this.yaw += this.curl * ds;
  }

  /** Bends up and over anything of its own in the way, and out of the sand to begin with. */
  private climb(ds: number, erupting: boolean): void {
    if (erupting && this.pitch > -0.9 && this.lift > -BODY) {
      // The leap out: one clean arc over.
      this.pitch -= ds / ARC;
      if (this.pitch > -0.2) return;
    }
    if (erupting && this.pitch > 0) return;
    const need = erupting ? 0 : this.spine.trail.clearance(-Math.sin(this.yaw), -Math.cos(this.yaw), this.tuning.girth);
    const to = clamp((need - this.lift) * 0.1, -0.85, 0.75);
    this.pitch += clamp(to - this.pitch, -ds / 18, ds / 18);
  }
}
