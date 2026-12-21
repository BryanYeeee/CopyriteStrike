// The directional dodge (docs/characters/m-man.md §6.5): a front somersault, a side slip (a
// barrel roll out of flight), or a braking back roll that ends spread-eagled. He faces the camera.
import { Vector3 } from 'three';
import { defineSection, num, type SectionValues } from '../../../config/params';
import { facingDirection, horizontalSpeed, yawFromDirection } from '../../../movement/states/common';
import type { MotorContext, MovementState, PoseId } from '../../../movement/types';
import type { Profile } from '../../../physics/CharacterBody';
import { Cooldown } from '../../Cooldown';
import { FLIGHT } from '../flight';
import type { DodgeDirection } from './direction';

export const DODGE = 'mman.dodge';

export const dodgeSection = defineSection({
  id: 'dodge', label: 'Dodge', scope: 'fighter', order: 51, collapsed: false,
  params: {
    forwardTime: num('Front roll time', 0.28, 0.15, 1.1, 0.01, 's'),
    sideTime: num('Barrel roll time', 0.22, 0.15, 1, 0.01, 's'),
    backTime: num('Back roll time', 0.34, 0.15, 1, 0.01, 's'),
    brakeHold: num('Brake hold', 0.18, 0, 0.55, 0.01, 's'),
    rollSpeed: num('Front roll speed', 13, 3, 40, 0.5, 'm/s'),
    sideSpeed: num('Side roll speed', 14, 3, 40, 0.5, 'm/s'),
    backPush: num('Back push', 3, 0, 10, 0.25, 'm/s'),
    backKeep: num('Sideways kept', 0.3, 0, 1, 0.05),
    dodgeCooldown: num('Cooldown', 0.1, 0, 1, 0.01, 's'),
  },
});
export type DodgeTuning = SectionValues<typeof dodgeSection>;

/** How fast a back roll bleeds off what speed is left (1/s). */
const BRAKE_DECAY = 7;

const _ahead = new Vector3();

export class DodgeState implements MovementState {
  readonly id = DODGE;
  readonly collisionResponse = 'project';
  private direction: DodgeDirection = 'forward';
  private readonly dir = new Vector3();
  private grounded = false;
  private peakSpeed = 0;
  private rollTime = 0;
  private holdTime = 0;
  private braking = false;
  private flying = false;
  /** From the end of a dodge; the passive ticks it. */
  readonly cooldown = new Cooldown();

  constructor(private readonly tuning: DodgeTuning) {}

  get snapToGround(): boolean { return this.grounded; }

  profile(): Profile {
    return this.direction === 'forward' && this.grounded ? 'low' : 'standing';
  }

  enter(ctx: MotorContext, from: string, payload?: unknown): void {
    this.flying = from === FLIGHT;
    const t = this.tuning;
    const v = ctx.velocity;
    this.direction = payload as DodgeDirection;
    this.grounded = ctx.ground.grounded;
    this.braking = false;
    this.holdTime = 0;
    this.face(ctx);
    facingDirection(ctx.facingYaw, _ahead);
    if (this.direction === 'back') {
      this.rollTime = t.backTime;
      this.holdTime = t.brakeHold;
      // Stop dead on the press tick: a small push back, little of the sideways speed.
      const along = v.x * _ahead.x + v.z * _ahead.z;
      v.x = (v.x - _ahead.x * along) * t.backKeep - _ahead.x * t.backPush;
      v.z = (v.z - _ahead.z * along) * t.backKeep - _ahead.z * t.backPush;
      v.y = 0;
      return;
    }
    if (this.direction === 'forward') {
      this.rollTime = t.forwardTime;
      this.dir.copy(_ahead);
      this.peakSpeed = Math.max(t.rollSpeed, v.x * _ahead.x + v.z * _ahead.z);
    } else {
      this.rollTime = t.sideTime;
      const right = this.direction === 'right' ? 1 : -1;
      this.dir.set(-_ahead.z * right, 0, _ahead.x * right);
      this.peakSpeed = t.sideSpeed;
    }
    if (this.flying) {
      // Level: no height lost, and his flying speed carries on under the roll.
      const along = Math.max(0, v.x * _ahead.x + v.z * _ahead.z);
      const side = this.direction === 'forward' ? 0 : this.peakSpeed;
      const forward = this.direction === 'forward' ? Math.max(t.rollSpeed, along) : along;
      v.set(_ahead.x * forward + this.dir.x * side, 0, _ahead.z * forward + this.dir.z * side);
      return;
    }
    v.set(this.dir.x * this.peakSpeed, this.grounded ? 0 : v.y, this.dir.z * this.peakSpeed);
  }

  update(ctx: MotorContext, dt: number): void {
    const t = ctx.timeInState;
    if (t >= this.rollTime + this.holdTime - 1e-9) {
      this.finish(ctx);
      return;
    }
    this.face(ctx);
    this.braking = this.direction === 'back' && t >= this.rollTime - 1e-9;
    const v = ctx.velocity;
    if (this.direction === 'back') {
      // No gravity: he hangs where he stopped.
      v.multiplyScalar(Math.exp(-BRAKE_DECAY * dt));
      v.y = 0;
      return;
    }
    if (this.flying) {
      v.y = 0;
      return;
    }
    // A wall may have turned the roll: follow what is left of the velocity.
    const actual = horizontalSpeed(v);
    if (actual > 0.5) this.dir.set(v.x / actual, 0, v.z / actual);
    const run = ctx.tuning.ground.runSpeed;
    const speed = actual < 0.05 ? 0
      : run + (this.peakSpeed - run) * Math.exp(-ctx.tuning.roll.rollFriction * t);
    const { gravity, maxFallSpeed } = ctx.tuning.air;
    const vy = this.grounded ? 0 : Math.max(v.y - gravity * dt, -maxFallSpeed);
    v.set(this.dir.x * speed, vy, this.dir.z * speed);
  }

  postMove(ctx: MotorContext): void {
    this.grounded = ctx.ground.grounded;
    if (this.grounded && ctx.velocity.y < 0) ctx.velocity.y = 0;
  }

  exit(): void {
    this.cooldown.start(this.tuning.dodgeCooldown);
  }

  /** A `.fly` suffix marks a dodge out of flight, which keeps him in the flying position. */
  pose(): PoseId {
    const way = this.braking ? 'brake' : this.direction;
    if (this.flying) return `${DODGE}.${way}.fly`;
    if (way === 'left') return `${DODGE}.slipLeft`;
    if (way === 'right') return `${DODGE}.slipRight`;
    return `${DODGE}.${way}`;
  }

  /** Through the roll, then through the brake's hold. */
  progress(ctx: MotorContext): number {
    const t = ctx.timeInState;
    if (this.braking) return this.holdTime > 0 ? Math.min(1, (t - this.rollTime) / this.holdTime) : 1;
    return this.rollTime > 0 ? Math.min(1, t / this.rollTime) : 1;
  }

  private face(ctx: MotorContext): void {
    const look = ctx.intents.cameraForward;
    ctx.facingYaw = yawFromDirection(look.x, look.z);
  }

  private finish(ctx: MotorContext): void {
    if (ctx.intents.jumpHeld && !ctx.ground.grounded) ctx.transition(FLIGHT);
    else if (ctx.ground.grounded) ctx.transition('ground');
    else ctx.transition('air', { powered: true });
  }
}
