// The Suit's Space: a tap jumps, and holding it on turns the jump into the elbow drop (§12).
import { MathUtils, Vector3 } from 'three';
import type { HitSpec } from '../../../combat/types';
import { SOLIDS } from '../../../physics/collisionGroups';
import { createHit } from '../../../physics/PhysicsWorld';
import type { AbilityContext } from '../../types';
import { bodyPoint, reachTo } from '../combo/targeting';
import { ELBOW, ElbowState } from './ElbowState';
import type { SuitTuning } from './tuning';

const DOWN = new Vector3(0, -1, 0);
/** How far below him he looks for the floor (m). */
const DEEP = 80;
/** The broken ground, against the slam's radius. */
const CRACKED = 0.6;
const _from = new Vector3();
const _way = new Vector3();
const _at = new Vector3();
const _floor = createHit();

export class ElbowDrop {
  private state!: ElbowState;
  /** Since a jump, while Space has stayed down; -1 without one. */
  private held = -1;
  private readonly hit: HitSpec = { damage: 0, baseKnockback: 0, knockbackGrowth: 0, launchAngle: 0, sparkColor: 0xffcb39 };

  init(ctx: AbilityContext, t: SuitTuning): () => void {
    this.state = new ElbowState(t, () => this.slam(ctx, t));
    ctx.motor.registerState(this.state);
    return ctx.events.on('movement:jumped', () => { this.held = 0; });
  }

  busy(ctx: AbilityContext): boolean { return ctx.motor.snapshot.stateId === ELBOW; }

  /** `free`: his hands aren't busy with something else. */
  update(ctx: AbilityContext, t: SuitTuning, free: boolean, dt: number): void {
    if (this.busy(ctx)) {
      this.held = -1;
      if (this.state.phase === 'rise' || this.state.phase === 'hang') this.find(ctx, t);
      ctx.motor.attachPoint = this.state.phase === 'landed' ? null : this.state.target;
      return;
    }
    if (this.held < 0) return;
    this.held = ctx.intents.jumpHeld && ctx.motor.snapshot.stateId === 'air' || this.held === 0 ? this.held + dt : -1;
    if (this.held < t.leapHold || !free) return;
    this.held = -1;
    this.find(ctx, t);
    ctx.motor.requestState(ELBOW);
    ctx.events.emit('ability:used', { ability: 'fnj.leap' });
  }

  /** The floor under the crosshair, no farther than `dropRange`. */
  private find(ctx: AbilityContext, t: SuitTuning): void {
    const { target } = this.state;
    const feet = ctx.self.position;
    _way.subVectors(ctx.aim.point, feet).setY(0);
    const far = _way.length();
    if (far > t.dropRange) _way.multiplyScalar(t.dropRange / far);
    // Never through a wall: he stops short of it.
    const reach = _way.length();
    _from.copy(feet).y += t.height / 2;
    if (reach > 1e-3 && ctx.physics.castSphere(_from, t.radius * 0.9, _at.copy(_way).divideScalar(reach), reach, SOLIDS, _floor)) {
      _way.multiplyScalar(_floor.distance / reach);
    }
    target.copy(feet).add(_way);
    _from.set(target.x, feet.y + t.height / 2, target.z);
    target.y = ctx.physics.raycast(_from, DOWN, DEEP, SOLIDS, _floor) ? _from.y - _floor.distance : feet.y - DEEP;
  }

  private slam(ctx: AbilityContext, t: SuitTuning): void {
    const { hit } = this;
    const { position } = ctx.self;
    const fall = Math.min(1, this.state.height / t.dropFull);
    const radius = MathUtils.lerp(t.dropRadius, t.dropRadiusFull, fall);
    hit.damage = MathUtils.lerp(t.dropDamage, t.dropDamageFull, fall);
    hit.baseKnockback = t.dropBase;
    hit.knockbackGrowth = t.dropGrowth;
    hit.launchAngle = t.dropAngle;
    _from.copy(position).y += 0.8;
    for (const c of ctx.combat.all) {
      if (reachTo(ctx, c, _from, radius) === Infinity) continue;
      _way.subVectors(c.position, position).setY(0);
      if (_way.lengthSq() < 1e-6) _way.set(-Math.sin(ctx.self.facingYaw), 0, -Math.cos(ctx.self.facingYaw));
      ctx.combat.dealHit(c, hit, _way.normalize(), ctx.self.id, 'fnj.elbow', bodyPoint(c, _from.y, _at));
    }
    const { x, y, z } = position;
    ctx.events.emit('ability:used', { ability: 'fnj.elbow', x, y, z, radius, charge: fall });
    ctx.events.emit('ability:used', { ability: 'fnj.crack', x, y, z, radius: radius * CRACKED });
    ctx.events.emit('camera:shake', { damage: hit.damage });
  }

  reset(): void { this.held = -1; }
}
