// The Suit coming down (§12): Space held on turns a jump into the elbow drop, and a punch in the air
// into a dive onto one fist. Either lands on the ring.
import { MathUtils, Vector3 } from 'three';
import type { HitSpec } from '../../../combat/types';
import { SOLIDS } from '../../../physics/collisionGroups';
import { createHit } from '../../../physics/PhysicsWorld';
import type { AbilityContext } from '../../types';
import { bodyPoint, reachTo } from '../combo/targeting';
import { ELBOW, ElbowState } from './ElbowState';
import type { Hand } from './Punches';
import type { SuitTuning } from './tuning';

const DOWN = new Vector3(0, -1, 0);
/** How far below him he looks for the floor (m). */
const DEEP = 80;
/** The broken ground, against the slam's radius. */
const CRACKED = 0.6;
/** Lower than this he just lands (m). */
const LOW = 1;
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

  /** Space still down from the jump: he keeps his speed until it becomes the leap. */
  climbing(t: SuitTuning): boolean { return this.held >= 0 && this.held < t.leapHold; }

  busy(ctx: AbilityContext): boolean { return ctx.motor.snapshot.stateId === ELBOW; }

  /** On his way up or hanging: he can still change his mind. */
  leaping(ctx: AbilityContext): boolean {
    return this.busy(ctx) && (this.state.phase === 'rise' || this.state.phase === 'hang');
  }

  /** High enough to dive. */
  high(ctx: AbilityContext): boolean {
    return this.leaping(ctx) || (ctx.motor.snapshot.stateId === 'air' && ctx.self.position.y - this.state.target.y > LOW);
  }

  /** Straight down onto the ring, fist first. */
  dive(ctx: AbilityContext, t: SuitTuning, hand: Hand): void {
    this.held = -1;
    this.find(ctx, t);
    this.state.dive(hand);
    if (!this.busy(ctx)) ctx.motor.requestState(ELBOW);
  }

  /** `free`: his hands aren't busy with something else. */
  update(ctx: AbilityContext, t: SuitTuning, free: boolean, dt: number): void {
    if (this.busy(ctx)) {
      this.held = -1;
      if (this.leaping(ctx)) this.find(ctx, t);
      ctx.motor.attachPoint = this.state.phase === 'landed' ? null : this.state.target;
      return;
    }
    if (ctx.motor.snapshot.stateId === 'air') this.find(ctx, t);
    else this.state.target.copy(ctx.self.position);
    ctx.motor.attachPoint = this.high(ctx) ? this.state.target : null;
    if (this.held < 0) return;
    this.held = ctx.intents.jumpHeld && ctx.motor.snapshot.stateId === 'air' || this.held === 0 ? this.held + dt : -1;
    if (this.held < t.leapHold || !free) return;
    this.held = -1;
    ctx.motor.requestState(ELBOW);
    ctx.events.emit('ability:used', { ability: 'fnj.leap' });
  }

  /** The floor under the crosshair, no farther than `dropRange`, and closer from low down. */
  private find(ctx: AbilityContext, t: SuitTuning): void {
    const { target } = this.state;
    const feet = ctx.self.position;
    _way.subVectors(ctx.aim.point, feet).setY(0);
    const far = _way.length();
    _from.copy(feet).y += t.height / 2;
    const up = ctx.physics.raycast(_from, DOWN, DEEP, SOLIDS, _floor) ? Math.max(0, _floor.distance - t.height / 2) : DEEP;
    const range = Math.min(t.dropRange, up * t.dropSlope);
    if (far > range) _way.multiplyScalar(range / far);
    // Never through a wall: he stops short of it.
    const reach = _way.length();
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
    const { fist } = this.state;
    const ability = fist ? 'fnj.smash' : 'fnj.elbow';
    const fall = Math.min(1, this.state.height / t.dropFull);
    const radius = fist ? t.fistRadius : MathUtils.lerp(t.dropRadius, t.dropRadiusFull, fall);
    hit.damage = fist ? t.fistDamage : MathUtils.lerp(t.dropDamage, t.dropDamageFull, fall);
    hit.baseKnockback = fist ? t.fistBase : t.dropBase;
    hit.knockbackGrowth = fist ? t.fistGrowth : t.dropGrowth;
    hit.launchAngle = t.dropAngle;
    _from.copy(position).y += 0.8;
    for (const c of ctx.combat.all) {
      if (reachTo(ctx, c, _from, radius) === Infinity) continue;
      _way.subVectors(c.position, position).setY(0);
      if (_way.lengthSq() < 1e-6) _way.set(-Math.sin(ctx.self.facingYaw), 0, -Math.cos(ctx.self.facingYaw));
      ctx.combat.dealHit(c, hit, _way.normalize(), ctx.self.id, ability, bodyPoint(c, _from.y, _at));
    }
    const { x, y, z } = position;
    ctx.events.emit('ability:used', { ability, x, y, z, radius, charge: fall });
    ctx.events.emit('ability:used', { ability: 'fnj.crack', x, y, z, radius: radius * CRACKED });
    ctx.events.emit('camera:shake', { damage: hit.damage });
  }

  reset(): void { this.held = -1; }
}
