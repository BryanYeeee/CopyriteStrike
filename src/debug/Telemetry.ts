// The last five seconds of movement plus last-action metrics. No allocation per tick.
import { Vector3 } from 'three';
import { SIM_DT } from '../core/constants';
import type { EventBus } from '../core/EventBus';
import type { GameEvents } from '../core/events';
import type { MotorSnapshot } from '../movement/types';

export const SAMPLE_COUNT = 300;

export class Telemetry {
  readonly time = new Float32Array(SAMPLE_COUNT);
  readonly speedH = new Float32Array(SAMPLE_COUNT);
  readonly vy = new Float32Array(SAMPLE_COUNT);
  readonly grounded = new Uint8Array(SAMPLE_COUNT);
  /** Index into `stateIds`. */
  readonly state = new Uint8Array(SAMPLE_COUNT);
  readonly stateIds: string[] = [];
  count = 0;
  private next = 0;

  readonly jump = { done: false, apex: 0, airTime: 0, distance: 0 };
  readonly slide = { done: false, distance: 0, duration: 0, entrySpeed: 0, exitSpeed: 0 };
  readonly roll = { done: false, distance: 0 };
  readonly swing = { done: false, duration: 0, maxSpeed: 0, releaseSpeed: 0 };

  private readonly last = new Vector3();
  private readonly jumpStart = new Vector3();
  private jumping = false;
  private jumpTop = 0;
  private jumpTicks = 0;
  private sliding = false;
  private slideDistance = 0;
  private slideTicks = 0;
  private rolling = false;
  private rollDistance = 0;
  private swinging = false;
  private swingTicks = 0;
  private swingTop = 0;
  // Events arrive mid-tick; they are applied when the tick is sampled.
  private jumped = false;
  private landed = false;

  listen(events: EventBus<GameEvents>): void {
    events.on('movement:jumped', () => (this.jumped = true));
    events.on('movement:landed', () => (this.landed = true));
    events.on('movement:slideStarted', ({ speed }) => {
      this.sliding = true;
      this.slideDistance = this.slideTicks = 0;
      this.slide.entrySpeed = speed;
    });
    events.on('movement:slideEnded', ({ speed }) => {
      this.sliding = false;
      this.slide.done = true;
      this.slide.distance = this.slideDistance;
      this.slide.duration = this.slideTicks * SIM_DT;
      this.slide.exitSpeed = speed;
    });
    events.on('movement:rollStarted', () => {
      this.rolling = true;
      this.rollDistance = 0;
    });
    events.on('movement:rollEnded', () => {
      this.rolling = false;
      this.roll.done = true;
      this.roll.distance = this.rollDistance;
    });
    events.on('ability:attached', () => {
      this.swinging = true;
      this.swingTicks = this.swingTop = 0;
    });
    events.on('ability:released', ({ speed }) => {
      if (!this.swinging) return; // only a swing is measured
      this.swinging = false;
      this.swing.done = true;
      this.swing.duration = this.swingTicks * SIM_DT;
      this.swing.maxSpeed = Math.max(this.swingTop, speed);
      this.swing.releaseSpeed = speed;
    });
  }

  reset(): void {
    this.time.fill(0);
    this.speedH.fill(0);
    this.vy.fill(0);
    this.grounded.fill(0);
    this.state.fill(0);
    this.stateIds.length = 0;
    this.count = this.next = 0;
    Object.assign(this.jump, { done: false, apex: 0, airTime: 0, distance: 0 });
    Object.assign(this.slide, { done: false, distance: 0, duration: 0, entrySpeed: 0, exitSpeed: 0 });
    Object.assign(this.roll, { done: false, distance: 0 });
    Object.assign(this.swing, { done: false, duration: 0, maxSpeed: 0, releaseSpeed: 0 });
    this.last.set(0, 0, 0);
    this.jumpStart.set(0, 0, 0);
    this.jumping = this.sliding = this.rolling = this.swinging = false;
    this.jumpTop = this.jumpTicks = this.slideDistance = this.slideTicks = 0;
    this.rollDistance = this.swingTicks = this.swingTop = 0;
    this.jumped = this.landed = false;
  }

  sample(snap: Readonly<MotorSnapshot>, simTime: number): void {
    this.record(snap, simTime);
    this.measure(snap);
    this.last.copy(snap.position);
  }

  /** Buffer index of the n-th sample, oldest first. */
  indexOf(n: number): number {
    return (this.next - this.count + n + SAMPLE_COUNT) % SAMPLE_COUNT;
  }

  private record(snap: Readonly<MotorSnapshot>, simTime: number): void {
    const i = this.next;
    this.time[i] = simTime;
    this.speedH[i] = Math.hypot(snap.velocity.x, snap.velocity.z);
    this.vy[i] = snap.velocity.y;
    this.grounded[i] = snap.grounded ? 1 : 0;
    let state = this.stateIds.indexOf(snap.stateId);
    if (state < 0) state = this.stateIds.push(snap.stateId) - 1;
    this.state[i] = state;
    this.next = (i + 1) % SAMPLE_COUNT;
    this.count = Math.min(this.count + 1, SAMPLE_COUNT);
  }

  private measure(snap: Readonly<MotorSnapshot>): void {
    const { position } = snap;
    const step = Math.hypot(position.x - this.last.x, position.z - this.last.z);
    if (this.sliding) {
      this.slideDistance += step;
      this.slideTicks++;
    }
    if (this.rolling) this.rollDistance += step;
    if (this.swinging) {
      this.swingTicks++;
      this.swingTop = Math.max(this.swingTop, snap.velocity.length());
    }

    if (this.jumping) {
      this.jumpTicks++;
      this.jumpTop = Math.max(this.jumpTop, position.y);
      if (this.landed) {
        this.jumping = false;
        this.jump.done = true;
        this.jump.apex = this.jumpTop - this.jumpStart.y;
        this.jump.airTime = this.jumpTicks * SIM_DT;
        this.jump.distance = Math.hypot(position.x - this.jumpStart.x, position.z - this.jumpStart.z);
      }
    }
    if (this.jumped) {
      // A buffered jump starts where it landed; the others where the last tick stood.
      this.jumpStart.copy(this.landed ? position : this.last);
      this.jumping = true;
      this.jumpTop = position.y;
      this.jumpTicks = this.landed ? 0 : 1;
    }
    this.jumped = this.landed = false;
  }
}
