// How a stroke moves the leader: a lunge at whoever is ahead, and a slower fall in the air (§7.1).
import { Vector3 } from 'three';
import type { Combatant } from '../../../combat/types';
import type { AbilityContext } from '../../types';

const _move = new Vector3();

export class Footwork {
  /** How far this stroke may carry him, and how much of that is left (m). */
  span = 0;
  private left = 0;

  begin(span: number): void { this.span = this.left = span; }

  /** `keep`: how near he wants to be, centre to centre. `share`: of what is left of the windup. */
  step(ctx: AbilityContext, near: Combatant, keep: number, share: number): void {
    _move.subVectors(near.position, ctx.self.position).setY(0);
    const gap = _move.length();
    // Spread evenly over the windup, so even a long chase glides.
    const step = Math.min(this.left, gap - keep) * share;
    if (step <= 0) return;
    this.left -= step;
    _move.multiplyScalar(step / gap);
    ctx.motor.addGroundMove(_move.x, _move.z);
  }

  /** `scale`: of the usual fall gravity. */
  float(ctx: AbilityContext, scale: number, dt: number): void {
    const { snapshot, tuning } = ctx.motor;
    if (snapshot.stateId !== 'air' || snapshot.velocity.y >= 0) return;
    const pull = tuning.air.gravity * tuning.air.fallGravityMultiplier;
    ctx.motor.addVelocity(_move.set(0, pull * (1 - scale) * dt, 0));
  }
}
