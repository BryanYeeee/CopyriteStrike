import { Vector3 } from 'three';
import { areAllies } from '../../../combat/CombatWorld';
import { chestOf } from '../../../combat/hitTests';
import type { Combatant, HitSpec } from '../../../combat/types';
import { facingDirection } from '../../../movement/states/common';
import type { AbilityContext } from '../../types';
import { ElementCurtain } from '../vfx/elementCurtain';
import { applyBurn } from './burn';
import type { FireTuning } from './tuning';

const out = new Vector3();
const chest = new Vector3();

export interface RingShape {
  radius(t: FireTuning): number;
  time(t: FireTuning): number;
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

  constructor(private readonly shape: RingShape) {}

  get travelling(): boolean { return this.age !== null; }

  /** `already` are ids this ring must pass by. */
  start(ctx: AbilityContext, t: FireTuning, center: Vector3, already?: ReadonlySet<string>): void {
    this.age = 0;
    this.center.copy(center);
    this.struck.clear();
    if (already) for (const id of already) this.struck.add(id);
    this.curtain.reset();
    this.sweep(ctx, t);
  }

  tick(ctx: AbilityContext, t: FireTuning, dt: number): void {
    if (this.age === null) return;
    this.age += dt;
    this.sweep(ctx, t);
    if (this.age >= this.shape.time(t) - 1e-9) this.age = null;
  }

  reset(): void {
    this.age = null;
    this.curtain.reset();
  }

  present(t: FireTuning, frameDt: number): void {
    this.mesh.visible = this.age !== null;
    if (this.age === null) return;
    this.mesh.position.copy(this.center);
    this.curtain.update(frameDt, this.shape.time(t) - this.age, this.radius(t) - t.clapThickness / 2,
      t.clapThickness, t.clapHeight, false);
  }

  private radius(t: FireTuning): number {
    const share = Math.min(1, (this.age ?? 0) / this.shape.time(t));
    return t.clapStart + (this.shape.radius(t) - t.clapStart) * share;
  }

  private sweep(ctx: AbilityContext, t: FireTuning): void {
    const radius = this.radius(t);
    for (const c of ctx.combat.all) {
      if (c.id === ctx.self.id || areAllies(ctx.self, c) || this.struck.has(c.id)) continue;
      if (this.inBand(c, radius, t)) this.strike(ctx, t, c);
    }
  }

  private inBand(c: Combatant, radius: number, t: FireTuning): boolean {
    const distance = Math.hypot(c.position.x - this.center.x, c.position.z - this.center.z);
    return distance - c.radius <= radius && distance + c.radius >= radius - t.clapThickness
      && c.position.y <= this.center.y + t.clapHeight && c.position.y + c.height >= this.center.y;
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
