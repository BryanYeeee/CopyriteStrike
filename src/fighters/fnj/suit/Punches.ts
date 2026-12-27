// The Suit's two fists (§12). One punch a press; the other hand may follow long before the same one can.
import { Vector3 } from 'three';
import type { Combatant, HitSpec } from '../../../combat/types';
import { yawFromDirection } from '../../../movement/states/common';
import type { AbilityContext } from '../../types';
import { Footwork } from '../combo/Footwork';
import { bodyPoint, pick, sweep } from '../combo/targeting';
import type { SuitTuning } from './tuning';

export type Hand = 'l' | 'r';
/** How far off the crosshair he still turns to someone (degrees). */
const ASSIST = 30;
const _eye = new Vector3();
const _at = new Vector3();

export class Punches {
  private hand: Hand | null = null;
  private time = 0;
  private landed = false;
  private next: Hand | null = null;
  /** Until the same hand is free again, after its recovery (s). */
  private rest = 0;
  private last: Hand | null = null;
  private target: Combatant | null = null;
  private readonly forward = new Vector3(0, 0, -1);
  private readonly step = new Footwork();
  private readonly found: Combatant[] = [];
  private readonly hit: HitSpec = { damage: 0, baseKnockback: 0, knockbackGrowth: 0, launchAngle: 0, sparkColor: 0xffcb39 };

  get active(): Hand | null { return this.hand; }

  press(hand: Hand): void { this.next = hand; }

  update(ctx: AbilityContext, t: SuitTuning, free: boolean, dt: number): void {
    const contact = t.punchWindup + t.punchStrike;
    this.rest = Math.max(0, this.rest - dt);
    if (!free) this.next = null;
    if (this.next) {
      const other = this.next !== (this.hand ?? this.last);
      const ready = this.hand
        ? other && this.landed && this.time >= contact + t.punchChain * t.punchRecovery - 1e-9
        : other || this.rest <= 0;
      if (ready) this.begin(ctx, t, this.next);
    }
    if (!this.hand) return;
    ctx.motor.face(yawFromDirection(this.forward.x, this.forward.z));
    this.time += dt;
    if (!this.landed) {
      if (this.target) this.step.step(ctx, this.target, t.radius + this.target.radius + 0.3, Math.min(1, dt / Math.max(dt, contact - this.time + dt)));
      if (this.time < contact - 1e-9) return;
      this.landed = true;
      this.strike(ctx, t);
    }
    if (this.time < contact + t.punchRecovery - 1e-9) return;
    this.hand = null;
    this.rest = t.punchRepeat;
  }

  private begin(ctx: AbilityContext, t: SuitTuning, hand: Hand): void {
    this.hand = this.last = hand;
    this.next = null;
    this.time = 0;
    this.landed = false;
    this.step.begin(t.punchLunge);
    this.eye(ctx, t);
    this.target = pick(ctx, _eye, t.punchReach + t.punchLunge, ASSIST);
    this.forward.copy(ctx.intents.cameraForward).setY(0).normalize();
    if (this.target) {
      _at.subVectors(this.target.position, ctx.self.position).setY(0);
      if (_at.lengthSq() > 1e-4) this.forward.copy(_at.normalize());
      bodyPoint(this.target, _eye.y, _at);
    } else _at.copy(_eye).addScaledVector(this.forward, t.punchReach);
    const contact = t.punchWindup + t.punchStrike, duration = contact + t.punchRecovery;
    ctx.events.emit('ability:used', {
      ability: 'fnj.suitPunch', variant: this.target ? hand : `${hand}-free`, x: _at.x, y: _at.y, z: _at.z, duration, charge: contact / duration,
    });
  }

  private eye(ctx: AbilityContext, t: SuitTuning): void { _eye.copy(ctx.self.position).y += t.height * 0.58; }

  private strike(ctx: AbilityContext, t: SuitTuning): void {
    const { hit } = this;
    hit.damage = t.punchDamage;
    hit.baseKnockback = t.punchBase;
    hit.knockbackGrowth = t.punchGrowth;
    hit.launchAngle = t.punchAngle;
    this.eye(ctx, t);
    for (const c of sweep(ctx, _eye, this.forward, t.punchReach, t.punchArc, this.found)) {
      ctx.combat.dealHit(c, hit, this.forward, ctx.self.id, 'fnj.suitPunch', bodyPoint(c, _eye.y, _at));
    }
  }

  /** `keep` leaves nothing queued either. */
  drop(): void {
    this.hand = this.next = this.last = null;
    this.rest = 0;
  }
}
