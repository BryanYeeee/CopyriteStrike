// 3 as F: the Aww Yeah punch (§11). Side by side they bump fists, F's right and J's left hit everything
// ahead of both, they hold the pose, and jump for joy.
import { Vector3 } from 'three';
import type { Combatant, HitSpec } from '../../../combat/types';
import { yawFromDirection } from '../../../movement/states/common';
import type { AbilityContext } from '../../types';
import { bodyPoint, reachTo, SHOULDER_HEIGHT } from '../combo/targeting';
import type { Duo } from '../duo/Duo';
import { HOLD, type HoldState } from '../duo/HoldState';
import type { PunchTuning } from '../tuning';

const _from = new Vector3();
const _to = new Vector3();
const _at = new Vector3();
/** How far above and below the fists still count (m). */
const TALL = 1.6;

export class DoublePunch {
  private time = -1;
  private landed = false;
  private readonly forward = new Vector3(0, 0, -1);
  private readonly hit: HitSpec = { damage: 0, baseKnockback: 0, knockbackGrowth: 0, launchAngle: 0, sparkColor: 0xb8ff3a };

  constructor(private readonly hold: HoldState) {}

  get busy(): boolean { return this.time >= 0; }

  begin(ctx: AbilityContext, t: PunchTuning): void {
    this.time = 0;
    this.landed = false;
    ctx.gate.begin('special', () => this.drop(ctx)); // first: it cancels the combo, and its poses
    this.forward.copy(ctx.intents.cameraForward).setY(0).normalize();
    ctx.motor.requestState(HOLD);
    const { x, y, z } = ctx.self.position;
    const contact = t.windup + t.strike, duration = contact + t.pose + t.recovery;
    ctx.events.emit('ability:used', {
      ability: 'fnj.hero', x: x + this.forward.x * t.length, y: y + SHOULDER_HEIGHT, z: z + this.forward.z * t.length,
      duration, charge: contact / duration, hold: t.pose,
    });
  }

  /** True on the tick it lands. */
  update(ctx: AbilityContext, t: PunchTuning, dt: number): boolean {
    if (!this.busy) return false;
    this.time += dt;
    ctx.motor.face(yawFromDirection(this.forward.x, this.forward.z));
    const contact = t.windup + t.strike;
    if (!this.landed) {
      if (this.time < contact - 1e-9) return false;
      this.landed = true;
      this.strike(ctx, t);
      return true;
    }
    if (this.time < contact + t.pose + t.recovery - 1e-9) return false;
    this.finish(ctx);
    return false;
  }

  /** One box over both lanes. */
  private strike(ctx: AbilityContext, t: PunchTuning): void {
    const { forward, hit } = this;
    hit.damage = t.damage;
    hit.baseKnockback = t.base;
    hit.knockbackGrowth = t.growth;
    hit.launchAngle = t.angle;
    _from.copy(ctx.self.position).lerp(ctx.module<Duo>('fnj.duo')!.partner.position, 0.5).setY(ctx.self.position.y + SHOULDER_HEIGHT);
    for (const c of ctx.combat.all) {
      _to.subVectors(c.position, _from);
      const along = _to.x * forward.x + _to.z * forward.z;
      const across = Math.abs(_to.x * forward.z - _to.z * forward.x);
      if (along < -c.radius || along > t.length + c.radius || across > t.width / 2 + c.radius) continue;
      if (_to.y > TALL || _to.y + c.height < -TALL || !this.open(ctx, c, t)) continue;
      ctx.combat.dealHit(c, hit, forward, ctx.self.id, 'fnj.hero', bodyPoint(c, _from.y, _at));
    }
    _to.copy(_from).addScaledVector(forward, Math.min(3, t.length));
    ctx.events.emit('camera:shake', { damage: t.shake });
    ctx.events.emit('ability:used', { ability: 'fnj.heroHit', x: _to.x, y: _to.y, z: _to.z, radius: t.width });
  }

  /** Not an ally, and not behind a wall. */
  private open(ctx: AbilityContext, c: Combatant, t: PunchTuning): boolean {
    return reachTo(ctx, c, _from, t.length + t.width) < Infinity;
  }

  private finish(ctx: AbilityContext): void {
    this.time = -1;
    this.hold.release = true;
    ctx.gate.end('special');
  }

  /** Interrupted. */
  drop(ctx: AbilityContext): void {
    if (!this.busy) return;
    this.finish(ctx);
    ctx.events.emit('ability:used', { ability: 'fnj.cancel' });
  }

  reset(): void {
    this.time = -1;
    this.hold.release = true;
  }
}
