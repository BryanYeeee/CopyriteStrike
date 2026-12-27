// Where each strike goes and who it hits, for both bodies (§7.2).
import { Vector3 } from 'three';
import type { Combatant, HitSpec } from '../../../combat/types';
import { facingDirection } from '../../../movement/states/common';
import { SOLIDS } from '../../../physics/collisionGroups';
import { createHit } from '../../../physics/PhysicsWorld';
import type { AbilityContext } from '../../types';
import type { Curse } from '../arsenal/Curse';
import { findPair, type PairId } from '../arsenal/pairs';
import type { Duo } from '../duo/Duo';
import { SIZE } from '../duo/formation';
import type { HeavyMove } from '../heavy/HeavyMove';
import type { ComboTuning } from '../tuning';
import type { Setup } from './bigs/Setup';
import { POKE, strokeCue, type Stroke } from './strokes';
import { atTip, bodyPoint, reachTo, SHOULDER_HEIGHT, sweep } from './targeting';

const _origin = new Vector3();
const _point = new Vector3();
const _toward = new Vector3();
const _dir = new Vector3();
const _wall = createHit();
const _hits: Combatant[] = [];
const SWORD_HEIGHT = 1.15 * SIZE;
/** The whip runs on past whoever it cuts (m). */
const WHIP_PAST = 2;
const FIST_SPARK = 0xff9a22;

export class Strikes {
  /** The leader's aim. */
  readonly forward = new Vector3(0, 0, -1);
  /** The last enemy the leader hit; the partner goes for it. */
  mark: Combatant | null = null;
  pairId: PairId = 'grass';
  private markLeft = 0;
  private ctx!: AbilityContext;
  private duo!: Duo;
  private heavy!: HeavyMove;
  private readonly hit: HitSpec = { damage: 0, baseKnockback: 0, knockbackGrowth: 0, launchAngle: 0 };

  constructor(private readonly setup: Setup) {}

  /** Before anything else each tick. */
  tick(ctx: AbilityContext, duo: Duo, heavy: HeavyMove, dt: number): void {
    this.ctx = ctx;
    this.duo = duo;
    this.heavy = heavy;
    if (!this.mark) return;
    this.markLeft -= dt;
    if (this.markLeft <= 0 || ctx.combat.get(this.mark.id) !== this.mark) this.mark = null;
  }

  follow(c: Combatant, t: ComboTuning): void {
    this.mark = c;
    this.markLeft = t.markTime;
  }

  reachOf(t: ComboTuning, byJ: boolean): number {
    return byJ ? t.punchReach : this.heavy[this.pairId].reach;
  }

  private leadArc(t: ComboTuning, byJ: boolean): number {
    return byJ || this.pairId === 'night' ? t.leadArc : this.heavy[this.pairId].arc;
  }

  /** The striker's shoulder. Null `duo`: the leader's. */
  private origin(duo: Duo | null, byJ: boolean): boolean {
    const led = !duo || byJ === duo.jLeads;
    _origin.copy(led ? this.ctx.self.position : duo.partner.position).y += byJ ? SHOULDER_HEIGHT : SWORD_HEIGHT;
    return led;
  }

  /** Whoever the leader could lunge at, `span` past his reach. */
  ahead(t: ComboTuning, byJ: boolean, span: number): Combatant | null {
    this.origin(null, byJ);
    return sweep(this.ctx, _origin, this.forward, this.reachOf(t, byJ) + span, this.leadArc(t, byJ), _hits)[0] ?? null;
  }

  /**
   * Which way a strike goes: the leader's stroke ahead; an answer at the mark, the lane's
   * nearest, or along it. An answer stays one even if its striker was swapped into the lead.
   */
  aim(t: ComboTuning, byJ: boolean, reach: number, leading: boolean, arc = t.laneArc): Combatant | null {
    const { ctx, duo } = this;
    const led = this.origin(duo, byJ);
    if (led) _dir.copy(this.forward);
    else facingDirection(duo.partner.yaw, _dir);
    if (leading) return sweep(ctx, _origin, _dir, reach, this.leadArc(t, byJ), _hits)[0] ?? null;
    const marked = this.mark && reachTo(ctx, this.mark, _origin, reach) < Infinity ? this.mark : null;
    const found = marked ?? sweep(ctx, _origin, _dir, reach, arc, _hits)[0] ?? null;
    if (!found) return null;
    _toward.subVectors(found.position, _origin).setY(0);
    if (_toward.lengthSq() > 1e-6) _dir.copy(_toward).normalize();
    return found;
  }

  /** Tells the presenters a strike has begun, and where it is going. `set`: its stroke table. */
  show(
    t: ComboTuning, byJ: boolean, set: string, index: number, contact: number, duration: number, leading: boolean,
  ): void {
    const { ctx } = this;
    const reach = this.reachOf(t, byJ);
    const found = this.aim(t, byJ, reach, leading);
    if (found) {
      bodyPoint(found, _origin.y, _point);
      if (!byJ && this.pairId === 'grass') this.stretch(reach);
    } else _point.copy(_origin).addScaledVector(_dir, ctx.physics.raycast(_origin, _dir, reach, SOLIDS, _wall) ? _wall.distance : reach);
    ctx.events.emit('ability:used', {
      ability: byJ ? 'fnj.punch' : 'fnj.slash', variant: strokeCue(set, index, !found),
      x: _point.x, y: _point.y, z: _point.z, duration, charge: contact / duration,
    });
  }

  /** The blade runs on past the nearest, to the farthest it will cut or a wall. `_point`: its tip. */
  private stretch(reach: number): void {
    let far = 0;
    for (const c of _hits) far = Math.max(far, c.position.distanceTo(_origin));
    _toward.subVectors(_point, _origin).normalize();
    far = Math.min(reach, far + WHIP_PAST);
    if (this.ctx.physics.raycast(_origin, _toward, far, SOLIDS, _wall)) far = _wall.distance;
    _point.copy(_origin).addScaledVector(_toward, far);
  }

  /** Everyone in the arc is struck, from the striker's own spot. No stroke: J's tuned punch. */
  land(t: ComboTuning, byJ: boolean, s: Stroke | null, leading: boolean): void {
    const { ctx, hit, setup } = this;
    const reach = this.reachOf(t, byJ);
    const first = this.aim(t, byJ, reach, leading);
    if (!first) return;
    sweep(ctx, _origin, _dir, reach, leading ? this.leadArc(t, byJ) : t.laneArc, _hits);
    if (leading) this.follow(first, t);
    const ability = byJ ? 'fnj.punch' : 'fnj.slash';
    for (const c of _hits) {
      const tip = !byJ && this.pairId === 'grass' && atTip(c, _origin, reach, this.heavy.grass.tipZone);
      if (tip) this.crack(c);
      else {
        hit.damage = s?.damage ?? t.punchDamage;
        hit.baseKnockback = s?.base ?? POKE[0];
        hit.knockbackGrowth = s?.growth ?? POKE[1];
        hit.launchAngle = s?.angle ?? POKE[2];
        hit.sparkColor = byJ ? FIST_SPARK : findPair(this.pairId)!.spark;
      }
      bodyPoint(c, _origin.y, _point);
      // Nothing spoils a set-up but the move it was made for.
      if (setup.protects(c, this.pairId, leading)) ctx.combat.damagePercent(c, hit.damage, ctx.self.id, ability);
      else {
        if (c === setup.target) setup.end();
        ctx.combat.dealHit(c, hit, _toward.subVectors(_point, _origin), ctx.self.id, ability, _point);
      }
      if (!byJ && this.pairId === 'night') ctx.module<Curse>('fnj.curse')!.add(ctx, c);
    }
    _hits.length = 0;
  }

  /** The whip's end snaps: a harder hit that launches. */
  private crack(c: Combatant): void {
    const { hit } = this;
    const t = this.heavy.grass;
    hit.damage = t.tipDamage;
    hit.baseKnockback = t.tipBase;
    hit.knockbackGrowth = t.tipGrowth;
    hit.launchAngle = t.tipAngle;
    hit.sparkColor = 0xffffff;
    bodyPoint(c, _origin.y, _point);
    this.ctx.events.emit('ability:used', { ability: 'fnj.tip', x: _point.x, y: _point.y, z: _point.z });
  }
}
