// A short mid-air dodge that also pushes down (docs/movement-system.md §8).
import { Vector3 } from 'three';
import type { Profile } from '../../physics/CharacterBody';
import type { MotorContext, MovementState, PoseId } from '../types';
import { facingDirection, yawFromDirection } from './common';

export class AirRollState implements MovementState {
  readonly id = 'airRoll';
  readonly snapToGround = false;
  readonly collisionResponse = 'project';
  readonly hints = { sprintDodge: 'Air roll' };
  private readonly dir = new Vector3(0, 0, -1);
  private duration = 0;

  profile(): Profile {
    return 'standing';
  }

  canEnter(ctx: MotorContext): boolean {
    return ctx.airRollsLeft > 0;
  }

  enter(ctx: MotorContext): void {
    const r = ctx.tuning.roll;
    const { wishDir, wishMag } = ctx.intents;
    const v = ctx.velocity;
    if (wishMag > 0) this.dir.copy(wishDir);
    else facingDirection(ctx.facingYaw, this.dir);
    ctx.facingYaw = yawFromDirection(this.dir.x, this.dir.z);
    // Never slows you down along the roll.
    const speed = Math.max(r.airRollSpeed, v.x * this.dir.x + v.z * this.dir.z);
    v.set(this.dir.x * speed, Math.min(v.y, -r.airRollDownSpeed), this.dir.z * speed);
    this.duration = r.airRollDuration; // captured: a change applies to the next roll
    ctx.airRollsLeft--;
    ctx.emit('movement:airRolled', { dir: { x: this.dir.x, z: this.dir.z } });
  }

  update(ctx: MotorContext, dt: number): void {
    const jump = ctx.airJumpsLeft > 0 && !ctx.tuning.holdAirJumps &&
      ctx.intents.peek('jump', ctx.tuning.air.jumpBufferTime);
    if (jump || ctx.timeInState >= this.duration - 1e-9) {
      ctx.transition('air'); // which consumes the jump
      return;
    }
    const { gravity, maxFallSpeed } = ctx.tuning.air;
    ctx.velocity.y = Math.max(ctx.velocity.y - gravity * dt, -maxFallSpeed);
  }

  postMove(ctx: MotorContext): void {
    if (!ctx.ground.grounded) return;
    ctx.emit('movement:landed', { impactSpeed: ctx.ground.impactSpeed });
    ctx.velocity.y = 0;
    ctx.airJumpsLeft = ctx.tuning.air.maxAirJumps;
    ctx.airRollsLeft = ctx.tuning.roll.maxAirRolls;
    ctx.transition(ctx.canEnter('roll') ? 'roll' : 'ground');
  }

  exit(): void {}

  pose(): PoseId {
    return 'airRoll';
  }

  progress(ctx: MotorContext): number {
    return this.duration > 0 ? Math.min(1, ctx.timeInState / this.duration) : 1;
  }
}
