// The stop (docs/characters/m-man.md §11): arms up and braking, then a front flip, or with someone
// in his hands, the hammer and its hold. The ability reads `struck` and does the hitting.
import type { MotorContext, MovementState, PoseId } from '../../../movement/types';
import { FLIGHT } from '../flight';
import type { SkyBreakerTuning } from './tuning';

export const SKY_BREAKER = 'mman.skyBreaker';

export class SkyBreakerState implements MovementState {
  readonly id = SKY_BREAKER;
  readonly snapToGround = false;
  readonly collisionResponse = 'project';
  readonly hints = { sprintDodge: '', slide: '', jump: '' };
  phase: 'windup' | 'flip' | 'spike' = 'windup';
  time = 0;
  /** The windup has just ended. */
  struck = false;
  spiking = false;

  constructor(private readonly tuning: SkyBreakerTuning) {}

  profile() { return 'standing' as const; }
  canBeInterrupted(): boolean { return false; }

  enter(_ctx: MotorContext): void {
    this.phase = 'windup';
    this.time = 0;
    this.struck = false;
  }

  exit(): void {}

  update(ctx: MotorContext, dt: number): void {
    const t = this.tuning;
    ctx.intents.consume('jump', ctx.tuning.air.jumpBufferTime);
    this.time += dt;
    const v = ctx.velocity;
    if (this.phase === 'windup') {
      v.multiplyScalar(Math.exp(-t.stopRate * dt));
      if (this.time < (this.spiking ? t.spikeWindup : t.windup)) return;
      this.phase = this.spiking ? 'spike' : 'flip';
      this.time = 0;
      this.struck = true;
      return;
    }
    v.set(0, 0, 0);
    if (this.time < (this.spiking ? t.spikeHold : t.flipTime)) return;
    if (ctx.intents.jumpHeld && !ctx.ground.grounded) ctx.transition(FLIGHT);
    else if (ctx.ground.grounded) ctx.transition('ground');
    else ctx.transition('air', { powered: true });
  }

  postMove(): void {}

  pose(): PoseId {
    if (this.phase === 'windup') return `${SKY_BREAKER}.${this.spiking ? 'raise' : 'windup'}`;
    return this.phase === 'spike' ? `${SKY_BREAKER}.spike` : SKY_BREAKER;
  }

  progress(): number {
    const t = this.tuning;
    const length = this.phase === 'windup' ? (this.spiking ? t.spikeWindup : t.windup)
      : this.phase === 'flip' ? t.flipTime : t.spikeHold;
    return length > 0 ? Math.min(1, this.time / length) : 1;
  }
}
