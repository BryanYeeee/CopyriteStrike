// How the head gets about: one S after another, without ever stopping dead, and the rush. The rest
// of the body follows where it has been. Sim only.
import { MathUtils } from 'three';
import { angleDelta, clamp, damp, moveToward } from '../../../core/math';
import type { Combatant } from '../../types';
import { BODY, HEAD, MOUTH } from './anatomy';
import type { RattlesnakeJakePhase } from './RattlesnakeJake';
import { RIPPLE, type Spine } from './Spine';
import type { RattlesnakeJakeTuning } from './tuning';
import { Weave, yawTo } from './Weave';

/** He comes up this steeply (rad), out of an arc this wide (m), this fast (m/s). */
const STEEP = 1.32, ARC = 30, BURST = 34;
/** He squeezes past columns closer than usual in a rush: his body still clears them. */
const SLIM = 0.93;
/** He aims the bite from this far off (m). */
const DUCK = 48;
/** How high he carries his neck in a charge, so that his open jaw clears the sand, and at most. */
const HIGH = 0.66, HIGHEST = 1.3;
/** The ripple runs down him this much faster than he moves (m/s), so no part of him is ever still. */
const SLIP = 9;

export class Crawl {
  yaw = 0;
  speed = 0;
  x = 0;
  z = 0;
  /** His belly's height off the sand. */
  lift = 0;
  pitch = 0;
  /** Metres left to run in a rush. */
  run = 0;
  /** Coming round at the player, rather than weaving. */
  closing = false;
  /** Past turning in a rush. */
  locked = false;
  readonly weave: Weave;
  /** The way he is going, S-bends aside, and how sharply that is turning (rad/m). */
  private way = 0;
  private drift = 0;
  /** Along the present bend, how far it swings, to which side, and over how many metres. */
  private bend = 0;
  private width = 0.9;
  private side = 1;
  private reach = 42;
  private swing = 1;
  /** How sharply the head is turning (rad/m). */
  private curl = 0;
  private readonly at = { x: 0, z: 0 };

  constructor(private readonly spine: Spine, private readonly tuning: RattlesnakeJakeTuning, private readonly random: () => number) {
    this.weave = new Weave(random);
  }

  /** Underground across the arena from `player`, pointing up. */
  start({ position: { x, z } }: Combatant): void {
    const from = Math.atan2(x, z) + Math.PI + (this.random() - 0.5) * 0.8;
    const { at, weave } = this;
    weave.reset();
    // Somewhere he can come up without a column in the way of his arch.
    for (let i = 0; i < 24; i++) {
      const angle = from + (i % 2 ? i : -i) * 0.09;
      at.x = Math.sin(angle) * 84;
      at.z = Math.cos(angle) * 76;
      weave.confine(at, 1.2);
      if (weave.open(at.x, at.z, at.x + (x * 0.3 - at.x) * 0.8, at.z + (z * 0.3 - at.z) * 0.8, 1.1)) break;
    }
    this.x = at.x;
    this.z = at.z;
    this.yaw = this.way = yawTo(x * 0.3 - at.x, z * 0.3 - at.z);
    this.pitch = STEEP;
    this.lift = -BODY * 2.4;
    this.speed = BURST;
    this.bend = this.run = this.curl = this.drift = this.swing = 0;
    this.closing = false;
    const flat = Math.cos(STEEP);
    this.spine.trail.bury(this.x, this.z, -Math.sin(this.yaw) * flat, Math.sin(STEEP), -Math.cos(this.yaw) * flat, -this.lift);
  }

  distance({ position }: Combatant): number { return Math.hypot(position.x - this.x, position.z - this.z); }

  /** How far he has to turn to face `target` (rad). */
  off({ position }: Combatant): number {
    return Math.abs(angleDelta(this.way, yawTo(position.x - this.x, position.z - this.z)));
  }

  /**
   * Whether he could rush `player` from here, and on `past` them, without climbing over himself. He can swerve round a
   * column on the way, but not on the last `stretch` (m).
   */
  clear(player: Combatant, past: number, stretch: number): boolean {
    const { x, z } = this, { girth } = this.tuning, { x: px, z: pz } = player.position;
    const distance = this.distance(player), last = Math.min(1, stretch / distance);
    if (!this.weave.open(px - (px - x) * last, pz - (pz - z) * last, px, pz, girth * SLIM)) return false;
    for (let ahead = 12; ahead < distance + past; ahead += 9) {
      const share = ahead / distance;
      if (this.spine.trail.crowding(x + (px - x) * share, z + (pz - z) * share, ahead, 2.1 * BODY * girth)) return false;
    }
    return true;
  }

  /** Moves the head at `rage` times his usual speed. `daze`: 0 for a crawl to a stop, 1 for none. Returns whether he ran into something. */
  step(dt: number, phase: RattlesnakeJakePhase, daze: number, rage: number, player: Combatant): boolean {
    const t = this.tuning, { spine, at } = this, cruise = t.speed * rage;
    const pace = phase === 'erupt' ? BURST : phase === 'rush' ? t.rushSpeed * (1 + (rage - 1) * 0.5)
      : phase === 'stalk' ? cruise * 1.2 : cruise * daze;
    // He gathers speed and sheds it; he never jerks.
    this.speed = moveToward(this.speed, pace, (phase === 'rush' ? 75 : this.speed > pace ? 34 : 24) * dt);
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
      if (crashed) this.speed *= 0.25;
    }
    spine.trail.moveHead(this.x, this.z, this.lift, phase === 'erupt');
    const { now } = spine;
    now.travelled = spine.trail.travelled;
    now.wave += (this.speed + SLIP * rage) * RIPPLE * dt;
    now.ripple = damp(now.ripple, t.ripple * t.girth, 1.5, dt);
    return crashed;
  }

  /** How far to rear to bring his open mouth to `player`. Never so low that it drags. */
  lunge(player: Combatant): number {
    if (this.distance(player) > DUCK) return HIGH;
    const { girth } = this.tuning;
    const neck = player.position.y + 5 * girth - this.lift - this.spine.radius(0);
    return clamp((neck / (HEAD * girth) + MOUTH - 0.3) / 1.05, HIGH, HIGHEST);
  }

  private turn(dt: number, ds: number, phase: RattlesnakeJakePhase, player: Combatant): void {
    const { weave, x, z, spine } = this, { girth, rushCommit, zigzag } = this.tuning;
    const toPlayer = yawTo(player.position.x - x, player.position.z - z);
    if (phase === 'rush') {
      const distance = this.distance(player), off = Math.abs(angleDelta(this.yaw, toPlayer));
      this.locked ||= distance < rushCommit && (off < 0.07 || distance < 20);
      const to = weave.steer(x, z, toPlayer, girth);
      const bend = this.locked ? 0 : clamp(angleDelta(this.yaw, to) / 12, -1 / 34, 1 / 34);
      this.curl = moveToward(this.curl, bend, ds * 0.012);
      if (!this.locked) this.yaw += this.curl * ds;
      this.way = this.yaw;
      this.drift = this.swing = 0;
      return;
    }

    // Where he is going, S-bends aside.
    const warning = phase === 'warn';
    const course = warning || (phase === 'stalk' && this.closing) ? toPlayer : weave.course(x, z, this.way, girth, dt);
    const plan = warning ? course : weave.plan(spine.trail, x, z, this.way, course, girth, dt);
    const sharp = warning ? 1 / 13 : 1 / 24;
    this.drift = moveToward(this.drift, clamp(angleDelta(this.way, plan) / 14, -sharp, sharp), ds * (warning ? 0.02 : 0.004));
    this.way += this.drift * ds;

    // The S-bends themselves: he looks where the wave will take him, so they come out round.
    this.swing = damp(this.swing, warning ? 0 : phase === 'stalk' && this.closing ? 0.7 : 1, warning ? 3.5 : 1.2, dt);
    this.bend += (ds * Math.PI) / this.reach;
    if (this.bend > Math.PI) {
      this.bend -= Math.PI;
      this.side = -this.side;
      this.width = 0.8 + 0.3 * this.random();
      this.reach = 37 + 12 * this.random();
    }
    const size = MathUtils.degToRad(zigzag) * this.width * this.side * this.swing;
    const wanted = this.way + size * Math.sin(this.bend);
    const to = warning ? wanted : weave.steer(x, z, wanted, girth);
    const swerve = Math.abs(angleDelta(wanted, to));
    const ahead = swerve > 0.05 ? 0 : this.drift + size * Math.cos(this.bend) * (Math.PI / this.reach);
    const tightest = warning ? 1 / 11 : 1 / (15.5 * girth);
    this.curl = moveToward(this.curl, clamp(ahead + angleDelta(this.yaw, to) / 9, -tightest, tightest), ds * (warning ? 0.03 : 0.012));
    this.yaw += this.curl * ds;
    // A swerve round a column is a change of course too.
    if (swerve > 0.05) this.way += clamp(angleDelta(wanted, to), -1, 1) * Math.min(1, ds / 30);
  }

  /** Bends up and over anything of his own he can't avoid, and out of the sand to begin with. */
  private climb(ds: number, erupting: boolean): void {
    if (erupting && this.pitch > -0.9 && this.lift > -BODY) {
      // The leap out: one clean arc over.
      this.pitch -= ds / ARC;
      if (this.pitch > -0.2) return;
    }
    if (erupting && this.pitch > 0) return;
    const need = erupting ? 0 : this.spine.trail.clearance(-Math.sin(this.yaw), -Math.cos(this.yaw), this.tuning.girth);
    const to = clamp((need - this.lift) * 0.09, erupting ? -0.85 : -0.4, 0.5);
    this.pitch += clamp(to - this.pitch, -ds / 26, ds / 26);
  }
}
