// The flank (docs/characters/m-man.md §8.3): a half circle behind the target's live position, a
// primed hang there, and the smash.
import { MathUtils, Vector3 } from 'three';
import type { Combatant } from '../../../combat/types';
import { yawFromDirection } from '../../../movement/states/common';
import type { MotorContext, MovementState, PoseId } from '../../../movement/types';
import { FLIGHT } from '../flight';
import { flankNormal, flankOffset } from './flankPath';
import type { FlankTuning } from './flankTuning';

export const FLANK = 'mman.flank';
/** The smash, in step with the right cross that draws it: the hit, then the follow-through. */
export const SMASH_CONTACT = 0.22;
export const SMASH_TIME = 0.42;
/** How far off the path a move can end before something is in the way (m). */
const BLOCKED = 0.4;

export type FlankPhase = 'travel' | 'primed' | 'smash';

const _chest = new Vector3();
const _goal = new Vector3();
const _to = new Vector3();

export class FlankState implements MovementState {
  readonly id = FLANK;
  readonly snapToGround = false;
  readonly collisionResponse = 'project';
  readonly hints = { sprintDodge: '', slide: '', jump: '' };
  phase: FlankPhase = 'travel';
  target: Combatant | null = null;
  /** Seconds in this phase. */
  time = 0;
  /** His own hitstop on the smash. */
  freeze = 0;
  private readonly d = new Vector3();
  private readonly n = new Vector3();
  private from = 0;
  private cameraYaw = 0;
  private readonly goal = new Vector3();
  private begun = false;

  constructor(private readonly tuning: FlankTuning) {}

  profile() { return 'standing' as const; }
  /** Only a zoom, asked for by holding RMB, may take over. */
  canBeInterrupted(byId: string): boolean {
    return byId === 'mman.zoom' || byId === 'mman.meteor' || byId === 'mman.skyBreaker';
  }

  /** A new flank, from here or from within one. The path starts on the next update. */
  aim(target: Combatant, cameraYaw: number): void {
    this.target = target;
    this.cameraYaw = cameraYaw;
    this.phase = 'travel';
    this.time = this.freeze = 0;
    this.begun = false;
  }

  smash(): void {
    this.phase = 'smash';
    this.time = 0;
  }

  enter(): void {}
  exit(): void { this.target = null; }

  update(ctx: MotorContext, dt: number): void {
    ctx.intents.consume('jump', ctx.tuning.air.jumpBufferTime);
    const target = this.target;
    if (!target) {
      this.finish(ctx);
      return;
    }
    _chest.copy(target.position).y += target.height / 2;
    if (!this.begun) this.begin(ctx);
    if (this.freeze > 0) {
      this.freeze -= dt;
      ctx.velocity.set(0, 0, 0);
      return;
    }
    this.time += dt;
    const t = this.tuning;
    if (this.phase === 'travel') {
      const share = Math.min(1, this.time / t.flankTime);
      flankOffset(this.d, this.n, this.from, t.flankGap, share, _goal).add(_chest);
      _goal.y -= ctx.profile === 'low' ? 0 : ctx.body.standingHeight / 2;
      this.goal.copy(_goal);
      ctx.velocity.copy(_goal).sub(ctx.position).divideScalar(dt);
    } else {
      // Hanging with him, at his pace.
      ctx.velocity.copy(target.velocity).clampLength(0, t.matchMax);
      if ((this.phase === 'primed' && this.time >= t.primeTime) ||
        (this.phase === 'smash' && this.time >= SMASH_TIME)) this.finish(ctx);
    }
    _to.copy(_chest).sub(ctx.position).setY(0);
    if (this.phase !== 'travel' && _to.lengthSq() > 1e-4) ctx.facingYaw = yawFromDirection(_to.x, _to.z);
  }

  postMove(ctx: MotorContext): void {
    if (this.phase !== 'travel' || !this.target) {
      if (ctx.ground.grounded && ctx.velocity.y < 0) ctx.velocity.y = 0;
      return;
    }
    // There, or stopped short by a wall: either way he is primed where he is.
    const blocked = ctx.position.distanceTo(this.goal) > BLOCKED;
    if (!blocked && this.time < this.tuning.flankTime - 1e-9) return;
    this.phase = 'primed';
    this.time = 0;
    ctx.velocity.copy(this.target.velocity).clampLength(0, this.tuning.matchMax);
    ctx.facingYaw = yawFromDirection(-this.d.x, -this.d.z);
  }

  pose(): PoseId {
    return this.phase === 'travel' ? FLANK : `${FLANK}.${this.phase}`;
  }

  progress(): number {
    const length = this.phase === 'travel' ? this.tuning.flankTime
      : this.phase === 'primed' ? this.tuning.primeTime : SMASH_TIME;
    return Math.min(1, this.time / length);
  }

  private begin(ctx: MotorContext): void {
    this.begun = true;
    this.d.copy(_chest).sub(ctx.position);
    this.d.y -= ctx.body.standingHeight / 2;
    this.from = Math.max(0.01, this.d.length());
    this.d.divideScalar(this.from);
    flankNormal(this.d, this.cameraYaw, this.n);
    // He ends up looking back the way he came, and the camera comes round onto the target.
    ctx.emit('camera:lookTurn', {
      yaw: yawFromDirection(-this.d.x, -this.d.z),
      pitch: Math.asin(MathUtils.clamp(-this.d.y, -1, 1)),
      delay: this.tuning.camDelay,
      time: this.tuning.camTime,
      at: this.target!.position,
      lift: this.target!.height / 2,
    });
  }

  private finish(ctx: MotorContext): void {
    if (ctx.intents.jumpHeld && !ctx.ground.grounded) ctx.transition(FLIGHT);
    else if (ctx.ground.grounded) ctx.transition('ground');
    else ctx.transition('air', { powered: true });
  }
}
