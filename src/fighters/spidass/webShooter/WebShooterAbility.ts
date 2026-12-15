// LMB: a stream of webs at the crosshair, or a fan of them out of an air jump.
import { MathUtils, Vector3 } from 'three';
import type { ProjectileKind } from '../../../combat/Projectiles';
import type { ButtonState } from '../../../input/actions';
import { yawFromDirection } from '../../../movement/states/common';
import type { AbilityContext, AbilityModule, AbilityStatus } from '../../types';
import { isBusy } from '../busy';
import { handPoint, type Hand } from '../hands';
import { WALL_ID } from '../wallCrawl/WallCrawlState';
import { webKinds } from './kinds';
import { webShooterSection, type WebShooterTuning } from './tuning';

export const SHOOTER_ID = 'spidass.webShooter';

const EPSILON = 1e-9;
const UP = new Vector3(0, 1, 0);
const _from = new Vector3();
const _velocity = new Vector3();
const _aim = new Vector3();

export class WebShooterAbility implements AbilityModule {
  readonly id = SHOOTER_ID;
  private tuning!: WebShooterTuning;
  private kinds!: { web: ProjectileKind; spread: ProjectileKind };
  private unsubscribe: (() => void) | null = null;
  private readonly shown: AbilityStatus = { label: 'Shoot', cooldown: 0, active: false };
  private clock = 0;
  private nextShot = 0;
  private hand: Hand = 'R';
  /** When the latest air jump happened, and whether its spread is still unused. */
  private airJumpAt = -Infinity;
  private spreadReady = false;
  private spreadAt = Infinity;
  /** The body stays turned to the aim until then. */
  private faceUntil = -Infinity;

  init(ctx: AbilityContext): void {
    this.tuning = ctx.tuning.register(webShooterSection, { owner: ctx.def.id });
    this.kinds = webKinds(this.tuning);
    this.unsubscribe = ctx.events.on('movement:airJumped', () => {
      this.airJumpAt = this.clock;
      this.spreadReady = true;
    });
  }

  fixedUpdate(ctx: AbilityContext, button: Readonly<ButtonState>, dt: number): void {
    this.clock += dt;
    const busy = isBusy(ctx.motor.snapshot.stateId);
    const { flipDuration } = ctx.movement.air;

    if (button.pressed && !busy && this.spreadReady &&
        this.clock - this.airJumpAt <= flipDuration + EPSILON) {
      this.spreadReady = false;
      this.spreadAt = this.airJumpAt + flipDuration * this.tuning.spreadTiming;
      ctx.buttons.claim('primary'); // this press is the spread, not a stream
    } else if (button.held && !busy && this.clock >= this.nextShot - EPSILON) {
      this.shoot(ctx);
      // Keep the exact rhythm while held; restart it after a pause.
      const late = this.clock - this.nextShot >= dt;
      this.nextShot = (late ? this.clock : this.nextShot) + 1 / this.tuning.fireRate;
    }
    if (this.clock >= this.spreadAt - EPSILON) {
      this.spreadAt = Infinity;
      this.fan(ctx);
    }
    // On a wall the model is laid against it, so it keeps its own heading.
    const { stateId } = ctx.motor.snapshot;
    if (this.clock <= this.faceUntil && stateId !== WALL_ID && !isBusy(stateId)) {
      ctx.motor.face(this.aimYaw(ctx));
    }
    this.shown.active = button.held && !busy;
  }

  status(): Readonly<AbilityStatus> {
    return this.shown;
  }

  dispose(): void {
    this.unsubscribe?.();
  }

  private shoot(ctx: AbilityContext): void {
    const { position, facingYaw, stateId } = ctx.motor.snapshot;
    this.faceUntil = this.clock + this.tuning.shotFaceTime;
    const yaw = stateId === WALL_ID ? facingYaw : this.aimYaw(ctx);
    this.hand = this.hand === 'R' ? 'L' : 'R';
    handPoint(position, yaw, ctx.def.body.standingHeight, this.hand, _from);
    this.toward(ctx, _from, _velocity).multiplyScalar(this.tuning.webSpeed);
    ctx.projectiles.spawn(this.kinds.web, _from, _velocity, ctx.def.id);
    this.announce(ctx, 'shot', this.hand);
  }

  private fan(ctx: AbilityContext): void {
    const { spreadCount, spreadAngle, webSpeed } = this.tuning;
    const { position } = ctx.motor.snapshot;
    this.faceUntil = this.clock + this.tuning.shotFaceTime;
    _from.copy(position).y += ctx.def.body.tetherOrigin;
    this.toward(ctx, _from, _aim);
    const arc = MathUtils.degToRad(spreadAngle);
    for (let i = 0; i < spreadCount; i++) {
      const turn = spreadCount > 1 ? arc * (i / (spreadCount - 1) - 0.5) : 0;
      _velocity.copy(_aim).applyAxisAngle(UP, turn).multiplyScalar(webSpeed);
      ctx.projectiles.spawn(this.kinds.spread, _from, _velocity, ctx.def.id);
    }
    this.announce(ctx, 'spread');
  }

  private aimYaw(ctx: AbilityContext): number {
    return yawFromDirection(ctx.aim.dir.x, ctx.aim.dir.z);
  }

  /** Unit vector from `from` to what the crosshair rests on. */
  private toward(ctx: AbilityContext, from: Vector3, out: Vector3): Vector3 {
    const { point, dir } = ctx.aim;
    out.copy(point).sub(from);
    // Something hard against the camera can put the aim point behind the hand.
    if (out.dot(dir) <= 0) return out.copy(dir);
    return out.normalize();
  }

  private announce(ctx: AbilityContext, variant: string, hand?: Hand): void {
    const { x, y, z } = ctx.aim.point;
    ctx.events.emit('ability:used', { ability: SHOOTER_ID, variant, hand, x, y, z });
  }
}
