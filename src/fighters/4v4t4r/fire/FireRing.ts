import { Vector3 } from 'three';
import { areAllies } from '../../../combat/CombatWorld';
import { chestOf } from '../../../combat/hitTests';
import type { Combatant, HitSpec } from '../../../combat/types';
import { facingDirection } from '../../../movement/states/common';
import type { AbilityContext } from '../../types';
import { earthField } from '../earth/EarthField';
import { ElementCurtain } from '../vfx/elementCurtain';
import { applyBurn } from './burn';
import type { FireTuning } from './tuning';

const out = new Vector3();
const chest = new Vector3();

export interface RingShape {
  radius(t: FireTuning): number;
  time(t: FireTuning): number;
  thickness(t: FireTuning): number;
  height(t: FireTuning): number;
  /** Particle size, so a huge ring still reads as fire. */
  readonly grain: number;
  readonly hit: HitSpec;
  readonly ability: string;
}

/** A band of fire racing out from a fixed point, hitting each enemy it passes over once. */
export class FireRing {
  private readonly curtain = new ElementCurtain();
  readonly mesh = this.curtain.mesh;
  private readonly center = new Vector3();
  private readonly struck = new Set<string>();
  /** Seconds it has been travelling, or null. */
  private age: number | null = null;
  /** 0 normally, up to 1 for the biggest slam. */
  private power = 0;
  private boost = 0;

  constructor(private readonly shape: RingShape) {}

  get travelling(): boolean { return this.age !== null; }

  private limit = Infinity;
  private quenched: (() => void) | null = null;

  private from: number | null = null;
  private extra = 0;
  private slow = 1;

  /** Launched off the halo: it starts that wide and reaches further. Set before `start`. */
  launchFrom(radius: number | null, extra = 0, slow = 1): void {
    this.from = radius;
    this.extra = extra;
    this.slow = slow;
  }

  /** It stops at `radius` and calls `then`. Set before `start`. */
  quenchAt(radius: number, then: (() => void) | null): void {
    this.limit = radius;
    this.quenched = then;
  }

  /** `already` are ids this ring must pass by. */
  start(ctx: AbilityContext, t: FireTuning, center: Vector3, already?: ReadonlySet<string>,
    power = 0, boost = 0): void {
    this.power = power;
    this.boost = boost;
    this.age = 0;
    this.center.copy(center);
    this.struck.clear();
    if (already) for (const id of already) this.struck.add(id);
    this.curtain.reset();
    this.sweep(ctx, t);
    const { x, y, z } = this.center;
    ctx.events.emit('ability:ring', {
      x, y, z, start: this.from ?? t.clapStart, reach: this.reach(t),
      duration: this.time(t), width: this.thickness(t), height: this.height(t),
      grain: this.shape.grain * (1 + this.power * 0.2),
      limit: Number.isFinite(this.limit) ? this.limit : undefined,
    });
  }

  tick(ctx: AbilityContext, t: FireTuning, dt: number): void {
    if (this.age === null) return;
    this.age += dt;
    this.sweep(ctx, t);
    if (this.radius(t) >= this.limit) {
      this.age = null;
      this.quenched?.();
    } else if (this.age >= this.time(t) - 1e-9) this.age = null;
  }

  reset(): void {
    this.age = null;
    this.curtain.reset();
  }

  present(t: FireTuning, frameDt: number): void {
    this.mesh.visible = this.age !== null;
    if (this.age === null) return;
    this.mesh.position.copy(this.center);
    const thickness = this.thickness(t);
    this.curtain.update(frameDt, this.time(t) - this.age, this.radius(t) - thickness / 2,
      thickness, this.height(t), false, this.shape.grain * (1 + this.power * 0.2));
  }

  private time(t: FireTuning): number {
    return this.shape.time(t) * this.slow;
  }

  private thickness(t: FireTuning): number {
    return this.shape.thickness(t) * (1 + this.power * this.boost * 0.6);
  }

  private height(t: FireTuning): number {
    return this.shape.height(t) * (1 + this.power * this.boost * 0.25);
  }

  private radius(t: FireTuning): number {
    const share = Math.min(1, (this.age ?? 0) / this.time(t));
    const reach = this.reach(t);
    const start = this.from ?? t.clapStart;
    return start + (reach - start) * share;
  }

  private reach(t: FireTuning): number {
    return this.shape.radius(t) * (1 + this.power * this.boost) + this.extra;
  }

  private sweep(ctx: AbilityContext, t: FireTuning): void {
    const radius = this.radius(t);
    earthField(ctx).ringSweep(ctx, this.center, radius, this.height(t));
    for (const c of ctx.combat.all) {
      if (c.id === ctx.self.id || areAllies(ctx.self, c) || this.struck.has(c.id)) continue;
      if (this.inBand(c, radius, t)) this.strike(ctx, t, c);
    }
  }

  private inBand(c: Combatant, radius: number, t: FireTuning): boolean {
    const distance = Math.hypot(c.position.x - this.center.x, c.position.z - this.center.z);
    return distance - c.radius <= radius && distance + c.radius >= radius - this.thickness(t)
      && c.position.y <= this.center.y + this.height(t) && c.position.y + c.height >= this.center.y;
  }

  private strike(ctx: AbilityContext, t: FireTuning, c: Combatant): void {
    this.struck.add(c.id);
    out.set(c.position.x - this.center.x, 0, c.position.z - this.center.z);
    if (out.lengthSq() < 1e-6) facingDirection(ctx.self.facingYaw, out);
    else out.normalize();
    ctx.combat.dealHit(c, this.shape.hit, out, ctx.self.id, this.shape.ability, chestOf(c, chest));
    applyBurn(ctx, t, c.id);
  }
}
