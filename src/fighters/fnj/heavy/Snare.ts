// Grass's RMB (§9.1): the blade wraps an enemy. Hold to slam them down and keep them there; tap to
// yank them to J. Both start the same way, so neither waits to see which it is. Once wrapped, only
// letting go frees them (or F being launched): not distance, walls or a roll.
import { Vector3 } from 'three';
import type { Combatant, HitSpec, Reel } from '../../../combat/types';
import { facingDirection, yawFromDirection } from '../../../movement/states/common';
import { SOLIDS } from '../../../physics/collisionGroups';
import { createHit } from '../../../physics/PhysicsWorld';
import type { AbilityContext } from '../../types';
import { ATTACK_STATES } from '../actionRules';
import { feetOf } from '../combo/bigs/aheadOfF';
import { pick, reachTo } from '../combo/targeting';
import type { Duo } from '../duo/Duo';
import { SIZE } from '../duo/formation';
import type { FlurryTuning, GrassTuning } from '../tuning';

const DOWN = new Vector3(0, -1, 0);
const _eye = new Vector3();
const _at = new Vector3();
const _hit = createHit();
const SPARK = 0xa8dc3a;
const EYE = 1.15 * SIZE;
const EPS = 1e-9;
/** The slam looks this far down for a floor (m). */
const DROP = 40;
/** Extra time for the yank before it gives up on a blocked way (s). */
const LATE = 0.2;
const CRACK = 1.4;

type Phase = 'off' | 'lash' | 'lift' | 'slam' | 'hold' | 'yank' | 'recover';

export class Snare {
  private phase: Phase = 'off';
  private time = 0;
  /** Since the press, whatever the attack speed. */
  private pressed = 0;
  private wait = 0;
  private missed = false;
  /** F's own doing, after J's bat: how far he reaches. */
  private solo: FlurryTuning | null = null;
  private readonly feet = new Vector3();
  private target: Combatant | null = null;
  private floor: number | null = null;
  private readonly held = new Vector3();
  /** The yank has been shown: it waits for the hit's freeze to end. */
  private pulled = false;
  private readonly from = new Vector3();
  private readonly reel: Reel = {
    point: new Vector3(), speed: 0, popUp: 0, stun: 0, timeLeft: Infinity,
    velocity: new Vector3(), // held still: letting go gives nobody back the speed they were caught at
  };
  private readonly hit: HitSpec = {
    damage: 0, baseKnockback: 0, knockbackGrowth: 0, launchAngle: 0, stun: 0, sparkColor: SPARK,
  };

  get busy(): boolean { return this.phase !== 'off'; }
  /** F is doing it by himself, whoever leads. */
  get alone(): boolean { return this.busy && !!this.solo; }
  /** Whoever is pinned to the floor. */
  get pinned(): Combatant | null { return this.phase === 'hold' ? this.target : null; }

  begin(ctx: AbilityContext, duo: Duo, t: GrassTuning, rate: number): void {
    this.solo = null;
    this.feet.copy(feetOf(ctx, duo, false));
    this.lash(ctx, t, pick(ctx, this.eye(), t.snareRange, t.snareAssist), rate);
  }

  /** F alone catches someone J has batted away, and pulls them in, or pins them if RMB is held (§10). */
  snatch(ctx: AbilityContext, duo: Duo, t: GrassTuning, solo: FlurryTuning, target: Combatant, rate: number): void {
    this.feet.copy(feetOf(ctx, duo, false));
    if (ctx.combat.get(target.id) !== target || reachTo(ctx, target, this.eye(), solo.chaseRange) === Infinity) return;
    this.solo = solo;
    this.lash(ctx, t, target, rate);
  }

  private lash(ctx: AbilityContext, t: GrassTuning, target: Combatant | null, rate: number): void {
    this.enter('lash');
    this.pressed = 0;
    this.target = target;
    ctx.gate.begin('heavy', () => this.drop(ctx));
    // Ahead of someone in flight.
    if (target) this.middle(target, _at).addScaledVector(target.velocity, this.solo ? t.snareLash : 0);
    else _at.copy(this.eye()).addScaledVector(ctx.aim.dir, t.snareRange);
    const duration = t.snareLash + t.snareMiss;
    ctx.events.emit('ability:used', {
      ability: 'fnj.slash', variant: this.target ? 'snare' : 'snare-free',
      x: _at.x, y: _at.y, z: _at.z, duration: duration / rate, charge: t.snareLash / duration,
    });
  }

  /** `dt` is scaled by the attack speed. */
  update(ctx: AbilityContext, duo: Duo, t: GrassTuning, held: boolean, ready: boolean, rate: number, dt: number): void {
    if (!this.busy) return;
    this.time += dt;
    this.pressed += dt / rate;
    this.feet.copy(feetOf(ctx, duo, false));
    if (this.phase === 'recover') {
      if (this.time < this.wait - EPS) return;
      this.finish(ctx);
      if (held && this.missed && ready && !this.solo) this.begin(ctx, duo, t, rate); // still held: he keeps trying
      return;
    }
    if (this.phase === 'lash') {
      this.face(ctx, duo);
      if (this.time >= t.snareLash - EPS) this.wrap(ctx, t, rate);
      return;
    }
    const { target, reel } = this;
    if (this.phase === 'yank' && target?.reel !== reel) {
      this.recover(ctx, t.snareRecovery);
      return;
    }
    // Reset, or taken by someone else.
    if (!target || target.reel !== reel || ctx.combat.get(target.id) !== target) {
      this.recover(ctx, t.snareRecovery);
      return;
    }
    if (this.phase === 'yank') {
      // Watching them go by would swing J round, and the spot with him.
      this.byJ(ctx, duo, t, reel.point);
      if (!this.pulled && target.position.distanceToSquared(this.held) > 1e-6) {
        this.pulled = true;
        this.show(ctx, 'yank', reel.point, target, reel.point.distanceTo(target.position) / t.yankSpeed);
      }
      return;
    }
    this.face(ctx, duo);
    if (this.phase === 'lift') this.lift(ctx, duo, t, target, held, rate);
    else if (this.phase === 'slam') this.slam(ctx, t, target, dt);
    else if (!held || (t.maxHold > 0 && this.time >= t.maxHold - EPS)) this.recover(ctx, t.snareRecovery);
  }

  private wrap(ctx: AbilityContext, t: GrassTuning, rate: number): void {
    const range = this.solo?.chaseRange ?? t.snareRange;
    const target = this.target ??= this.solo ? null : pick(ctx, this.eye(), range, t.snareAssist);
    if (!target || target.reel || ctx.combat.get(target.id) !== target ||
      reachTo(ctx, target, this.eye(), range) === Infinity) {
      this.target = null;
      this.recover(ctx, t.snareMiss);
      this.missed = true;
      return;
    }
    const { reel } = this;
    this.enter('lift');
    this.from.copy(target.position);
    this.floor = this.under(ctx, target);
    reel.point.copy(this.from);
    reel.follow = reel.pinned = true;
    target.tether = null;
    target.reel = reel;
    this.show(ctx, 'wrap', _at.copy(this.from).setY(this.from.y + t.snareLift), target, t.snareLiftTime / rate);
  }

  private lift(ctx: AbilityContext, duo: Duo, t: GrassTuning, target: Combatant, held: boolean, rate: number): void {
    if (!held && !this.solo && this.pressed < t.snareTap) {
      this.yank(ctx, duo, t, target);
      return;
    }
    const share = t.snareLiftTime > 0 ? Math.min(1, this.time / t.snareLiftTime) : 1;
    this.reel.point.y = this.from.y + t.snareLift * share;
    if (share < 1) return;
    // By himself he waits this long, so there is time to take hold of RMB.
    if (!held && this.solo) {
      this.yank(ctx, duo, t, target);
      return;
    }
    if (this.floor === null) {
      this.recover(ctx, t.snareRecovery); // nothing to slam them into
      return;
    }
    this.enter('slam');
    const fall = (this.reel.point.y - this.floor) / t.slamSpeed;
    this.show(ctx, 'slam', _at.copy(this.reel.point).setY(this.floor), target, fall / rate);
  }

  private slam(ctx: AbilityContext, t: GrassTuning, target: Combatant, dt: number): void {
    const { reel, hit } = this;
    reel.point.y = Math.max(this.floor!, reel.point.y - t.slamSpeed * dt);
    if (reel.point.y > this.floor! + EPS) return;
    this.enter('hold');
    hit.damage = t.slamDamage;
    hit.stun = t.slamStun;
    _at.copy(reel.point);
    ctx.combat.dealHit(target, hit, DOWN, ctx.self.id, 'fnj.snare', _at);
    ctx.events.emit('ability:used', { ability: 'fnj.crack', x: reel.point.x, y: this.floor!, z: reel.point.z, radius: CRACK });
  }

  private yank(ctx: AbilityContext, duo: Duo, t: GrassTuning, target: Combatant): void {
    const { reel, hit } = this;
    this.enter('yank');
    this.byJ(ctx, duo, t, reel.point);
    const distance = reel.point.distanceTo(target.position);
    target.reel = null;
    hit.damage = t.yankDamage;
    hit.stun = t.yankStun;
    ctx.combat.dealHit(target, hit, _at.subVectors(reel.point, target.position), ctx.self.id, 'fnj.yank', this.middle(target, _eye));
    reel.follow = reel.pinned = false;
    reel.speed = t.yankSpeed;
    reel.stun = t.yankStun;
    reel.timeLeft = distance / t.yankSpeed + LATE;
    target.reel = reel; // after the hit, which clears any reel
    this.held.copy(target.position);
    this.pulled = false;
  }

  /** In front of J, where his ball is. */
  private byJ(ctx: AbilityContext, duo: Duo, t: GrassTuning, out: Vector3): void {
    facingDirection(duo.jLeads ? ctx.self.facingYaw : duo.partner.yaw, out).multiplyScalar(t.yankPlace).add(feetOf(ctx, duo, true));
  }

  private under(ctx: AbilityContext, c: Combatant): number | null {
    _at.copy(c.position).y += c.radius;
    return ctx.physics.raycast(_at, DOWN, DROP, SOLIDS, _hit) ? _at.y - _hit.distance : null;
  }

  private eye(): Vector3 {
    _eye.copy(this.feet).y += EYE;
    return _eye;
  }

  private middle(c: Combatant, out: Vector3): Vector3 {
    out.copy(c.position).y += c.height / 2;
    return out;
  }

  private face(ctx: AbilityContext, duo: Duo): void {
    if (duo.jLeads) return; // F's body turns by itself
    if (!ATTACK_STATES.includes(ctx.motor.snapshot.stateId)) return; // a roll keeps its own way
    if (this.target) _at.subVectors(this.target.position, ctx.self.position).setY(0);
    else _at.copy(ctx.intents.cameraForward).setY(0);
    if (_at.lengthSq() > 1e-4) ctx.motor.face(yawFromDirection(_at.x, _at.z));
  }

  /** `feet`: where the target is being taken, over `duration`. */
  private show(ctx: AbilityContext, variant: 'wrap' | 'slam' | 'yank', feet: Readonly<Vector3>, c: Combatant, duration: number): void {
    ctx.events.emit('ability:used', {
      ability: 'fnj.snare', variant, x: feet.x, y: feet.y + c.height / 2, z: feet.z, duration, radius: c.radius,
    });
  }

  private enter(phase: Phase): void {
    this.phase = phase;
    this.time = 0;
  }

  private recover(ctx: AbilityContext, time: number): void {
    this.letGo(ctx);
    this.missed = false;
    this.wait = time;
    this.enter('recover');
  }

  private letGo(ctx: AbilityContext): void {
    if (this.target?.reel === this.reel) this.target.reel = null;
    this.target = null;
    if (this.phase !== 'lash') ctx.events.emit('ability:used', { ability: 'fnj.snare', variant: 'end' });
  }

  private finish(ctx: AbilityContext): void {
    this.phase = 'off';
    ctx.gate.end('heavy');
  }

  /** Interrupted: whoever is held goes free. */
  drop(ctx: AbilityContext): void {
    if (!this.busy) return;
    this.letGo(ctx);
    this.finish(ctx);
    ctx.events.emit('ability:used', { ability: 'fnj.cancel' });
  }

  reset(ctx: AbilityContext): void {
    if (!this.busy) return;
    this.letGo(ctx);
    this.phase = 'off';
  }
}
