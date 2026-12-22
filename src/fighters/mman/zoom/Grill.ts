// Heat vision on the one he carries (docs/characters/m-man.md §9.3): 1 stops the zoom, he holds
// them out and burns them, and letting go blasts them down and away.
import { MathUtils, Vector3 } from 'three';
import type { Combatant, HitSpec } from '../../../combat/types';
import type { AbilityContext } from '../../types';
import { LASER } from '../laser/LaserAbility';
import type { Carry } from './Carry';
import { grillSection, type GrillTuning } from './grillTuning';
import type { ZoomState } from './ZoomState';

export const GRILL = 'mman.grill';
const EYES = 0.84;
/** Seconds between telling the view where the beam ends. */
const SHOW_EVERY = 0.05;
const RED = 0xff4030;

const _eye = new Vector3();
const _at = new Vector3();
const _dir = new Vector3();

export class Grill {
  private tuning!: GrillTuning;
  private phase: 'off' | 'burn' | 'blast' = 'off';
  private time = 0;
  private hitIn = 0;
  private showIn = 0;
  private readonly spec: HitSpec = { damage: 0, baseKnockback: 0, knockbackGrowth: 0, launchAngle: 0 };

  constructor(private readonly carry: Carry, private readonly state: () => ZoomState) {}

  get active(): boolean { return this.phase !== 'off'; }

  init(ctx: AbilityContext): void {
    this.tuning = ctx.tuning.register(grillSection, { owner: ctx.def.id });
  }

  start(): void {
    this.phase = 'burn';
    this.time = this.hitIn = this.showIn = 0;
    this.state().startGrill(this.tuning.grillStop);
  }

  /** `held` is the key 1. */
  update(ctx: AbilityContext, dt: number, held: boolean): void {
    if (this.phase === 'off') return;
    const t = this.tuning;
    this.time += dt;
    if (this.phase === 'blast') {
      this.show(ctx, dt);
      if (this.time >= t.grillBlast) this.end(ctx);
      return;
    }
    this.carry.holdOut(ctx, dt);
    const target = this.carry.held;
    // Their reset, or something else took them.
    if (!target) {
      this.end(ctx);
      return;
    }
    this.aim(ctx, target);
    this.show(ctx, dt);
    // Nothing burns until he has stopped.
    if (this.time < t.grillStop) return;
    if (!held || this.time >= t.grillStop + t.grillTime) {
      this.blast(ctx, target);
      return;
    }
    this.hitIn -= dt;
    if (this.hitIn > 1e-9) return;
    this.hitIn = t.grillTick;
    this.hit(ctx, target, t.grillTickDamage, 0, 0);
  }

  /** Cut off: he was hit, or the zoom ended under it. */
  reset(ctx: AbilityContext): void {
    if (this.phase !== 'off') this.end(ctx);
  }

  private blast(ctx: AbilityContext, target: Combatant): void {
    const t = this.tuning;
    this.carry.drop();
    this.phase = 'blast';
    this.time = 0;
    this.hit(ctx, target, t.grillTickDamage, t.grillLaunchBase, t.grillLaunchGrowth);
    ctx.events.emit('ability:used', { ability: GRILL, variant: 'blast' });
  }

  private hit(
    ctx: AbilityContext, target: Combatant, damage: number, base: number, growth: number,
  ): void {
    const spec = this.spec;
    spec.damage = damage;
    spec.baseKnockback = base;
    spec.knockbackGrowth = growth;
    spec.launchAngle = MathUtils.radToDeg(Math.asin(MathUtils.clamp(_dir.y, -1, 1)));
    spec.landing = 'bounce';
    spec.sparkColor = RED;
    _eye.set(_dir.x, 0, _dir.z).normalize();
    ctx.combat.dealHit(target, spec, _eye, ctx.self.id, GRILL, _at);
  }

  /** From his eyes to their chest. */
  private aim(ctx: AbilityContext, target: Combatant): void {
    _eye.copy(ctx.self.position).y += ctx.self.height * EYES;
    _at.copy(target.position).y += target.height * 0.6;
    _dir.copy(_at).sub(_eye).normalize();
  }

  private show(ctx: AbilityContext, dt: number): void {
    this.showIn -= dt;
    if (this.showIn > 1e-9) return;
    this.showIn = SHOW_EVERY;
    // In the blast the beam stays where it was let go, following them no further.
    ctx.events.emit('ability:used', { ability: LASER, variant: 'beam', x: _at.x, y: _at.y, z: _at.z });
  }

  private end(ctx: AbilityContext): void {
    this.phase = 'off';
    this.state().endGrill();
    ctx.events.emit('ability:used', { ability: LASER, variant: 'off' });
  }
}
