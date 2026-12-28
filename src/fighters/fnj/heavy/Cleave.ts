// Demon's RMB, Blood Cleave: heave the sword overhead, let go, and the ground splits ahead (§9.3).
import { Vector3 } from 'three';
import type { Combatant, HitSpec } from '../../../combat/types';
import { lerp } from '../../../core/math';
import { facingDirection, yawFromDirection } from '../../../movement/states/common';
import { SOLIDS } from '../../../physics/collisionGroups';
import { createHit } from '../../../physics/PhysicsWorld';
import type { AbilityContext } from '../../types';
import { areAllies } from '../../../combat/CombatWorld';
import type { DemonTuning } from '../tuning';

const DOWN = new Vector3(0, -1, 0);
const UP = new Vector3(0, 1, 0);
const _at = new Vector3();
const _hit = createHit();
const SPARK = 0xff2f3f;
/** The crack climbs steps this high, and finds the floor this far under him (m). */
const STEP_UP = 0.7;
const DROP = 3.5;
/** Metres between the marks it leaves. */
const MARK = 0.75;

type Phase = 'off' | 'charge' | 'swing' | 'recover';

export class Cleave {
  private phase: Phase = 'off';
  private time = 0;
  private charge = 0;
  /** How far the crack has run; -1 when there is none. */
  private run = -1;
  private marked = 0;
  private readonly start = new Vector3();
  private readonly dir = new Vector3();
  private readonly struck = new Set<string>();
  private readonly hit: HitSpec = {
    damage: 0, baseKnockback: 0, knockbackGrowth: 0, launchAngle: 90, sparkColor: SPARK,
  };

  get busy(): boolean { return this.phase !== 'off'; }
  /** 0..1 while it is being raised. */
  get power(): number { return this.phase === 'charge' ? this.charge : 0; }

  begin(ctx: AbilityContext, t: DemonTuning, rate: number): void {
    if (this.busy) return;
    this.phase = 'charge';
    this.time = this.charge = 0;
    ctx.gate.begin('heavy', () => this.drop(ctx));
    ctx.events.emit('ability:used', { ability: 'fnj.windup', variant: 'slash', duration: t.cleaveCharge / rate });
  }

  /** `dt` is scaled by the attack speed. */
  update(ctx: AbilityContext, t: DemonTuning, held: boolean, rate: number, dt: number): void {
    this.spread(ctx, t, dt);
    if (!this.busy) return;
    this.time += dt;
    const look = ctx.intents.cameraForward;
    if (this.phase !== 'recover') ctx.motor.face(yawFromDirection(look.x, look.z));
    if (this.phase === 'charge') {
      const span = t.cleaveCharge - t.cleaveMin;
      this.charge = span > 0 ? Math.min(1, Math.max(0, (this.time - t.cleaveMin) / span)) : 1;
      if (held || this.time < t.cleaveMin - 1e-9) return;
      this.phase = 'swing';
      this.time = 0;
      this.show(ctx, t, rate);
    } else if (this.phase === 'swing') {
      if (this.time < t.cleaveSwing - 1e-9) return;
      this.phase = 'recover';
      this.time = 0;
      this.split(ctx);
    } else if (this.time >= t.cleaveRecovery - 1e-9) {
      this.phase = 'off';
      ctx.gate.end('heavy');
    }
  }

  private show(ctx: AbilityContext, t: DemonTuning, rate: number): void {
    const { position, facingYaw } = ctx.self;
    facingDirection(facingYaw, _at).multiplyScalar(2).add(position);
    const duration = t.cleaveSwing + t.cleaveRecovery;
    ctx.events.emit('ability:used', {
      ability: 'fnj.slash', variant: 'cleave-free', x: _at.x, y: _at.y, z: _at.z, duration: duration / rate, charge: t.cleaveSwing / duration,
    });
  }

  /** Starts the crack on the floor under him, if there is one near enough. */
  private split(ctx: AbilityContext): void {
    const look = ctx.intents.cameraForward;
    this.dir.copy(look).setY(0).normalize();
    this.struck.clear();
    this.start.copy(ctx.self.position);
    this.marked = 0;
    this.run = this.floor(ctx, this.start) ? 0 : -1;
  }

  private floor(ctx: AbilityContext, at: Vector3): boolean {
    _at.copy(at).y += STEP_UP;
    if (!ctx.physics.raycast(_at, DOWN, STEP_UP + DROP, SOLIDS, _hit)) return false;
    at.y = _at.y - _hit.distance;
    return true;
  }

  /** The front runs along the ground, stopping at walls and drops. */
  private spread(ctx: AbilityContext, t: DemonTuning, dt: number): void {
    if (this.run < 0) return;
    const { start, dir } = this;
    let step = Math.min(t.cleaveSpeed * dt, t.cleaveLength - this.run);
    _at.copy(start).addScaledVector(UP, STEP_UP);
    const blocked = ctx.physics.raycast(_at, dir, step, SOLIDS, _hit);
    if (blocked) step = _hit.distance;
    const from = this.run;
    this.strike(ctx, t, step);
    start.addScaledVector(dir, step);
    this.run += step;
    while (this.marked <= this.run) {
      _at.copy(start).addScaledVector(dir, this.marked - this.run);
      ctx.events.emit('ability:used', { ability: 'fnj.crack', variant: 'blood', x: _at.x, y: _at.y, z: _at.z, radius: t.cleaveWidth });
      this.marked += MARK;
    }
    if (blocked || this.run >= t.cleaveLength - 1e-6 || this.run === from || !this.floor(ctx, start)) this.run = -1;
  }

  /** Pops up everyone standing where the front passed this tick, once each. */
  private strike(ctx: AbilityContext, t: DemonTuning, step: number): void {
    const { start, dir, hit } = this;
    hit.damage = lerp(t.cleaveDamage, t.cleaveFull, this.charge);
    hit.fixedLaunch = lerp(t.cleavePop, t.cleavePopFull, this.charge);
    for (const c of ctx.combat.all) {
      if (c === ctx.self || areAllies(ctx.self, c) || this.struck.has(c.id)) continue;
      if (c.position.y > start.y + STEP_UP || c.position.y + c.height < start.y) continue;
      if (!this.passes(c, start, dir, step, t.cleaveWidth)) continue;
      this.struck.add(c.id);
      ctx.combat.dealHit(c, hit, UP, ctx.self.id, 'fnj.cleave', c.position);
    }
  }

  private passes(c: Combatant, start: Vector3, dir: Vector3, step: number, width: number): boolean {
    const x = c.position.x - start.x, z = c.position.z - start.z;
    const along = Math.min(step, Math.max(0, x * dir.x + z * dir.z));
    return Math.hypot(x - dir.x * along, z - dir.z * along) <= width + c.radius;
  }

  /** Interrupted. A crack already running carries on. */
  drop(ctx: AbilityContext): void {
    if (!this.busy) return;
    this.phase = 'off';
    ctx.gate.end('heavy');
    ctx.events.emit('ability:used', { ability: 'fnj.cancel' });
  }

  reset(): void {
    this.phase = 'off';
    this.run = -1;
    this.charge = 0;
  }
}
