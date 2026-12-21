// The zoom and the burst (docs/characters/m-man.md §8.1, §8.2): a windup, a rocket toward the
// camera, and a short drift out of it.
import { Vector3 } from 'three';
import { yawFromDirection } from '../../../movement/states/common';
import type { MotorContext, MovementState, PoseId } from '../../../movement/types';
import { FLIGHT } from '../flight';
import type { BurstTuning, ZoomTuning } from './tuning';

export const ZOOM = 'mman.zoom';
export type ZoomEntry = 'zoom' | 'burst';
type Phase = 'windup' | 'zoom' | 'drift' | 'burst' | 'decay';

const _want = new Vector3();

export class ZoomState implements MovementState {
  readonly id = ZOOM;
  readonly snapToGround = false;
  readonly collisionResponse = 'project';
  readonly hints = { sprintDodge: '', slide: '', jump: '' };
  phase: Phase = 'windup';
  /** RMB has been let go. */
  released = false;
  /** Someone is in his arms. */
  carrying = false;
  /** A burst asked for while he is still coming out of the last zoom. */
  private again = false;
  private time = 0;
  private speed = 0;
  private readonly dir = new Vector3();

  constructor(private readonly zoom: ZoomTuning, private readonly burst: BurstTuning) {}

  profile() { return 'standing' as const; }

  /** On the way out: a new tap may take over. */
  get ending(): boolean { return this.released || this.phase === 'drift' || this.phase === 'decay'; }

  /** Only a flank, once the zoom is on its way out. */
  canBeInterrupted(byId: string): boolean { return byId === 'mman.flank' && this.ending; }

  burstAgain(): void { this.again = true; }

  enter(ctx: MotorContext, _from: string, payload?: unknown): void {
    this.released = this.again = false;
    this.time = 0;
    this.phase = payload === 'burst' ? 'burst' : 'windup';
    this.dir.copy(ctx.intents.cameraForward);
    // Off the floor he can't dive into it.
    if (ctx.ground.grounded && this.dir.y < 0) this.dir.setY(0).normalize();
    this.face(ctx);
    if (this.phase === 'burst') ctx.velocity.copy(this.dir).multiplyScalar(this.burst.burstSpeed);
  }

  exit(): void {}

  update(ctx: MotorContext, dt: number): void {
    if (this.again) this.enter(ctx, ZOOM, 'burst');
    this.time += dt;
    ctx.intents.consume('jump', ctx.tuning.air.jumpBufferTime);
    const v = ctx.velocity;
    const look = ctx.intents.cameraForward;
    switch (this.phase) {
      case 'windup':
        v.multiplyScalar(Math.exp(-this.zoom.windupDrag * dt));
        this.dir.copy(look);
        this.face(ctx);
        if (this.time >= this.zoom.windup) this.next(this.released ? 'drift' : 'zoom', v);
        return;
      case 'zoom': {
        if (this.released) {
          this.next('drift', v);
          return;
        }
        // The faster he goes, the wider he turns.
        const rate = this.zoom.turnResponse * Math.sqrt(this.zoom.zoomSpeed / Math.max(1, v.length()));
        this.dir.lerp(look, 1 - Math.exp(-rate * dt)).normalize();
        v.copy(this.dir).multiplyScalar(this.zoom.zoomSpeed * ctx.moveSpeedScale);
        this.face(ctx);
        return;
      }
      case 'drift': {
        const left = 1 - this.time / this.zoom.drift;
        if (left <= 0) this.finish(ctx);
        else v.copy(this.dir).multiplyScalar(this.speed * left);
        return;
      }
      case 'burst':
        v.copy(this.dir).multiplyScalar(this.burst.burstSpeed * ctx.moveSpeedScale);
        if (this.time >= this.burst.burstTime) this.next('decay', v);
        return;
      case 'decay': {
        const p = this.time / this.burst.burstDecay;
        if (p >= 1) {
          this.finish(ctx);
          return;
        }
        // Down to flying speed if Space is held, else to a standstill.
        const end = ctx.intents.jumpHeld ? Math.min(this.speed, this.zoom.zoomSpeed * 0.7) : 0;
        v.copy(this.dir).multiplyScalar(this.speed + (end - this.speed) * p);
      }
    }
  }

  /** He skims the floor, as in flight. */
  postMove(ctx: MotorContext): void {
    if (ctx.ground.grounded && ctx.velocity.y < 0) ctx.velocity.y = 0;
  }

  pose(): PoseId {
    if (this.phase === 'windup') return `${ZOOM}.windup`;
    if (this.phase === 'drift' || this.phase === 'decay') return `${ZOOM}.drift`;
    if (this.phase === 'burst') return `${ZOOM}.burst`;
    return this.carrying ? `${ZOOM}.carry` : ZOOM;
  }

  progress(): number {
    const length = this.phase === 'windup' ? this.zoom.windup
      : this.phase === 'drift' ? this.zoom.drift
      : this.phase === 'decay' ? this.burst.burstDecay : this.burst.burstTime;
    return length > 0 ? Math.min(1, this.time / length) : 1;
  }

  private next(phase: Phase, velocity: Vector3): void {
    this.phase = phase;
    this.time = 0;
    this.speed = velocity.length();
  }

  private face(ctx: MotorContext): void {
    _want.copy(this.dir).setY(0);
    if (_want.lengthSq() > 1e-4) ctx.facingYaw = yawFromDirection(_want.x, _want.z);
  }

  private finish(ctx: MotorContext): void {
    if (ctx.intents.jumpHeld && !ctx.ground.grounded) ctx.transition(FLIGHT);
    else if (ctx.ground.grounded) ctx.transition('ground');
    else ctx.transition('air', { powered: true });
  }
}
