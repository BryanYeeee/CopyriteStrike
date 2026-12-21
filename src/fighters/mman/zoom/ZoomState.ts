// The zoom and the burst (docs/characters/m-man.md §8.1, §8.2): a windup, a rocket toward the
// camera, a faster gear after long enough (§8.5), and a drift out of it.
import { Vector3 } from 'three';
import { yawFromDirection } from '../../../movement/states/common';
import type { MotorContext, MovementState, PoseId } from '../../../movement/types';
import { FLIGHT } from '../flight';
import type { AccelTuning } from './accelTuning';
import { chargeAt, driftFor, speedAt } from './charge';
import type { BurstTuning, ZoomTuning } from './tuning';

export const ZOOM = 'mman.zoom';
export type ZoomEntry = 'zoom' | 'burst';
type Phase = 'windup' | 'zoom' | 'drift' | 'burst' | 'decay' | 'endlag' | 'grill';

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
  /** The beam is on: plain flight, with the accel clock stopped. */
  lasering = false;
  /** The charged punch is live. */
  swinging = false;
  /** How far through the swing's pose (0..1). */
  swingShare = 0;
  /** Seconds of unbroken zoom; held at none while he carries. */
  private flown = 0;
  private driftTime = 0;
  private endlag = 0;
  private freeze = 0;
  private stopTime = 0;
  private grillDone = false;
  /** A burst asked for while he is still coming out of the last zoom. */
  private again = false;
  private time = 0;
  private speed = 0;
  private readonly dir = new Vector3();

  constructor(
    private readonly zoom: ZoomTuning,
    private readonly burst: BurstTuning,
    private readonly accel: AccelTuning,
  ) {}

  /** Heat vision: he comes to a stop over `time` and stays until it is over. */
  startGrill(time: number): void {
    this.phase = 'grill';
    this.time = this.flown = 0;
    this.swinging = false;
    this.stopTime = time;
    this.grillDone = false;
    this.speed = -1;
  }

  endGrill(): void { this.grillDone = true; }

  /** Seconds left before the accel phase, or null when it isn't counting. */
  get accelIn(): number | null {
    const left = this.accel.accelDelay - this.flown;
    return this.phase === 'zoom' && !this.carrying && left > 0 ? left : null;
  }

  /** Seconds into the accel phase. */
  get accelTime(): number { return Math.max(0, this.flown - this.accel.accelDelay); }

  /** How big the charged punch would be now. */
  get charge(): number { return chargeAt(this.accelTime, this.accel.chargeGain, this.accel.chargeHalf); }

  /** After the charged punch: he hangs in its follow-through, hitstop first. */
  startEndlag(time: number, freeze: number): void {
    this.phase = 'endlag';
    this.time = this.flown = 0;
    this.swinging = false;
    this.endlag = time;
    this.freeze = freeze;
  }

  profile() { return 'standing' as const; }

  /** On the way out: a new tap may take over. */
  get ending(): boolean {
    if (this.phase === 'endlag' || this.phase === 'grill') return false;
    return this.released || this.phase === 'drift' || this.phase === 'decay';
  }

  /** Only a flank, once the zoom is on its way out. */
  canBeInterrupted(byId: string): boolean {
    if (byId === 'mman.meteor' || byId === 'mman.skyBreaker') return true;
    return byId === 'mman.flank' && this.ending;
  }

  burstAgain(): void { this.again = true; }

  enter(ctx: MotorContext, _from: string, payload?: unknown): void {
    this.released = this.again = this.swinging = false;
    this.swingShare = 0;
    this.time = this.flown = this.freeze = 0;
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
    if (this.freeze > 0) {
      this.freeze -= dt;
      ctx.velocity.set(0, 0, 0);
      return;
    }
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
        if (this.released && !this.swinging) {
          this.next('drift', v);
          return;
        }
        // The faster he goes, the wider he turns.
        const rate = this.zoom.turnResponse * Math.sqrt(this.zoom.zoomSpeed / Math.max(1, v.length()));
        this.dir.lerp(look, 1 - Math.exp(-rate * dt)).normalize();
        if (this.carrying) this.flown = 0;
        else if (!this.lasering) this.flown += dt;
        const a = this.accel;
        const speed = speedAt(this.accelTime, this.zoom.zoomSpeed, a.accelMaxSpeed, a.accelTau);
        v.copy(this.dir).multiplyScalar(speed * ctx.moveSpeedScale);
        this.face(ctx);
        return;
      }
      case 'drift': {
        const left = 1 - this.time / this.driftTime;
        if (left <= 0) this.finish(ctx);
        else v.copy(this.dir).multiplyScalar(this.speed * left);
        return;
      }
      case 'grill': {
        if (this.grillDone) {
          this.finish(ctx);
          return;
        }
        if (this.speed < 0) this.speed = v.length();
        v.copy(this.dir).multiplyScalar(this.speed * Math.max(0, 1 - this.time / this.stopTime));
        this.face(ctx);
        return;
      }
      case 'endlag':
        // Dead stop: he hangs where the big one left him.
        v.set(0, 0, 0);
        if (this.time < this.endlag) return;
        // Still holding RMB: off he goes again, and the delay starts over.
        if (this.released) this.finish(ctx);
        else {
          this.dir.copy(look);
          this.next('zoom', v);
        }
        return;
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
    if (this.phase === 'endlag') return `${ZOOM}.endlag`;
    if (this.phase === 'grill') return `${ZOOM}.grill`;
    if (this.carrying) return `${ZOOM}.carry`;
    if (this.lasering) return `${ZOOM}.laser`;
    if (this.swinging) return `${ZOOM}.big`;
    return this.accelTime > 0 ? `${ZOOM}.accel` : ZOOM;
  }

  progress(): number {
    if (this.swinging) return Math.min(1, this.swingShare);
    const length = this.phase === 'windup' ? this.zoom.windup
      : this.phase === 'drift' ? this.driftTime
      : this.phase === 'endlag' ? this.endlag
      : this.phase === 'decay' ? this.burst.burstDecay : this.burst.burstTime;
    return length > 0 ? Math.min(1, this.time / length) : 1;
  }

  private next(phase: Phase, velocity: Vector3): void {
    this.phase = phase;
    this.time = 0;
    this.speed = velocity.length();
    if (phase !== 'drift') return;
    const a = this.accel;
    this.driftTime = driftFor(this.speed, this.zoom.zoomSpeed, this.zoom.drift, a.driftPerSpeed, a.driftMax);
    this.flown = 0;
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
