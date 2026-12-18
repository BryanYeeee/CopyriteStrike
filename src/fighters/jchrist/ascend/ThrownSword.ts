// The thrown sword (docs/characters/j-christ.md §9.7): a fighter-local sim entity, like the book.
// It flies straight along the aim, point first, hits each target once, and where it stops it hangs
// in the air, turning. If the dive fails it flies back to his hands: it never teleports.
import { Vector3 } from 'three';
import { areAllies } from '../../../combat/CombatWorld';
import { chestOf } from '../../../combat/hitTests';
import type { Combatant, HitSpec } from '../../../combat/types';
import { SOLIDS } from '../../../physics/collisionGroups';
import { createHit } from '../../../physics/PhysicsWorld';
import type { AbilityContext } from '../../types';
import type { SwordTuning } from './swordTuning';

export const THROW_ID = 'jchrist.swordThrow';
export type ThrowPhase = 'idle' | 'fly' | 'hang' | 'return';
/** How close (m) it must be to his chest to be caught on its way back. */
const CATCH = 0.9;
/** The blade's reach for hitting, centred on the point we track (m). */
const HIT_RADIUS = 1.3;
/** Clearance kept from a solid when it stops (m). */
const SKIN = 0.3;
const _step = new Vector3();
const _chest = new Vector3();
const _hit = createHit();

/** What the presenter reads. */
export interface ThrownView {
  readonly away: boolean;
  readonly position: Vector3;
  readonly direction: Vector3;
  /** Radians, turned about the blade's own axis. */
  readonly roll: number;
  /** Blade size: 1, or larger out of a sprint. */
  readonly scale: number;
}

export class ThrownSword implements ThrownView {
  phase: ThrowPhase = 'idle';
  readonly position = new Vector3();
  readonly direction = new Vector3(0, 0, -1);
  roll = 0;
  scale = 1;
  private range = 0;
  private travelled = 0;
  private readonly struck = new Set<Combatant>();
  private readonly spec: HitSpec = { damage: 0, baseKnockback: 0, knockbackGrowth: 0, launchAngle: 30 };

  constructor(private readonly ctx: AbilityContext, private readonly t: SwordTuning) {}

  get away(): boolean {
    return this.phase !== 'idle';
  }

  /** Out of a sprint it goes farther, and is bigger. */
  throwFrom(origin: Vector3, aim: Vector3, sprint = false): void {
    this.range = this.t.swordThrowRange * (sprint ? this.t.throwSprintRange : 1);
    this.scale = sprint ? this.t.throwSprintScale : 1;
    this.phase = 'fly';
    this.position.copy(origin);
    this.direction.copy(aim).normalize();
    this.travelled = 0;
    this.roll = 0;
    this.struck.clear();
  }

  /** The dive failed: the sword comes back to his hands. */
  recall(): void {
    if (this.phase === 'fly' || this.phase === 'hang') this.phase = 'return';
  }

  /** Caught, or put away. */
  catchIt(): void {
    this.phase = 'idle';
  }

  reset(): void {
    this.phase = 'idle';
    this.struck.clear();
  }

  tick(dt: number): void {
    if (this.phase === 'idle') return;
    const { t } = this;
    if (this.phase === 'hang') {
      this.roll += dt * 2;
      return;
    }
    this.roll += dt * (this.phase === 'fly' ? 7 : 12);
    if (this.phase === 'return') {
      chestOf(this.ctx.self, _chest);
      _step.subVectors(_chest, this.position);
      const distance = _step.length();
      if (distance <= CATCH) {
        this.phase = 'idle';
        return;
      }
      this.direction.copy(_step).divideScalar(distance);
      this.position.addScaledVector(this.direction, Math.min(distance, t.swordThrowSpeed * dt));
      return;
    }
    let step = t.swordThrowSpeed * dt;
    const room = this.range - this.travelled;
    let stops = false;
    if (step >= room) {
      step = Math.max(0, room);
      stops = true;
    }
    if (step > 0 && this.ctx.physics.raycast(this.position, this.direction, step + SKIN, SOLIDS, _hit)) {
      step = Math.max(0, Math.min(step, _hit.distance - SKIN));
      stops = true;
    }
    this.position.addScaledVector(this.direction, step);
    this.travelled += step;
    this.ctx.combat.forEachInRadius(this.position, HIT_RADIUS * this.scale, this.ctx.self.id, this.contact);
    if (stops) this.phase = 'hang';
  }

  private readonly contact = (target: Combatant): void => {
    const { self, combat } = this.ctx;
    if (areAllies(self, target) || this.struck.has(target)) return;
    this.struck.add(target);
    const { spec, t } = this;
    spec.damage = t.swordThrowDamage;
    spec.baseKnockback = 7;
    spec.knockbackGrowth = 4;
    combat.dealHit(target, spec, this.direction, self.id, THROW_ID, this.position);
  };
}
