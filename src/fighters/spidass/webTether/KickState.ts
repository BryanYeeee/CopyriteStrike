// The drop kick: fly down the line at the webbed enemy, strike, and flip back off them
// (docs/spidass-kit.md §4).
import { Vector3 } from 'three';
import type { CombatWorld } from '../../../combat/CombatWorld';
import { chestOf } from '../../../combat/hitTests';
import type { HitSpec } from '../../../combat/types';
import { rotateFacingToward } from '../../../movement/states/common';
import type { MotorContext, MovementState, PoseId } from '../../../movement/types';
import type { Profile } from '../../../physics/CharacterBody';
import type { EnemyTether } from './EnemyTether';
import type { WebTetherTuning } from './tuning';

export const KICK_ID = 'spidass.webKick';

/** A wall the kick runs into more squarely than this ends it. */
const INTO_WALL = -0.5;
const _target = new Vector3();
const _dirH = new Vector3();

export class KickState implements MovementState {
  readonly id = KICK_ID;
  readonly snapToGround = false;
  readonly collisionResponse = 'project';
  /** Toward the target's chest, from Spidass's own. */
  private readonly dir = new Vector3();
  private distance = 0;
  private readonly hit: HitSpec = {
    damage: 0, baseKnockback: 0, knockbackGrowth: 0, launchAngle: 0,
  };

  constructor(
    private readonly tuning: WebTetherTuning,
    private readonly tether: EnemyTether,
    private readonly combat: CombatWorld,
    private readonly self: { id: string; chestHeight: number; radius: number },
  ) {}

  profile(): Profile {
    return 'standing';
  }

  canEnter(ctx: MotorContext): boolean {
    return !!this.tether.target && !ctx.headBlocked;
  }

  enter(ctx: MotorContext): void {
    this.aim(ctx);
    const { x, y, z } = _target;
    ctx.emit('ability:used', { ability: KICK_ID, x, y, z });
  }

  update(ctx: MotorContext, dt: number): void {
    if (!this.tether.target) {
      ctx.transition('air'); // the target reset or the line broke
      return;
    }
    this.aim(ctx);
    ctx.velocity.copy(this.dir).multiplyScalar(this.tuning.kickSpeed);
    _dirH.set(this.dir.x, 0, this.dir.z);
    if (_dirH.lengthSq() > 1e-4) {
      rotateFacingToward(ctx, _dirH.normalize(), ctx.tuning.ground.rotationSpeed, dt);
    }
  }

  postMove(ctx: MotorContext): void {
    const t = this.tuning;
    const target = this.tether.target;
    if (!target) return;
    this.aim(ctx);
    if (this.distance <= t.kickContactRange + this.self.radius + target.radius) {
      this.strike(ctx);
    } else if ((ctx.wall.touching && ctx.wall.normal.dot(this.dir) < INTO_WALL) ||
               ctx.timeInState >= t.kickMaxTime - 1e-9) {
      ctx.transition('air');
    }
  }

  exit(): void {
    this.tether.release();
  }

  pose(): PoseId {
    return 'dropKick';
  }

  private strike(ctx: MotorContext): void {
    const t = this.tuning;
    const target = this.tether.target!;
    this.hit.damage = t.kickDamage;
    this.hit.baseKnockback = t.kickBaseKnockback;
    this.hit.knockbackGrowth = t.kickKnockbackGrowth;
    this.hit.launchAngle = t.kickLaunchAngle;
    // Straight down onto them has no heading of its own: use the way Spidass faces.
    _dirH.set(this.dir.x, 0, this.dir.z);
    if (_dirH.lengthSq() < 1e-4) {
      _dirH.set(-Math.sin(ctx.facingYaw), 0, -Math.cos(ctx.facingYaw));
    }
    _dirH.normalize();
    this.tether.release();
    this.combat.dealHit(target, this.hit, _dirH, this.self.id, KICK_ID, chestOf(target, _target));
    ctx.velocity.copy(_dirH).multiplyScalar(-t.kickBounceBack);
    ctx.velocity.y = t.kickBounceUp;
    ctx.airJumpsLeft = ctx.tuning.air.maxAirJumps; // landing the kick earns the jump back
    ctx.emit('ability:used', { ability: KICK_ID, variant: 'contact' });
    ctx.transition('air');
  }

  /** Leaves the target's chest in `_target`. */
  private aim(ctx: MotorContext): void {
    chestOf(this.tether.target!, _target);
    this.dir.copy(_target).sub(ctx.position);
    this.dir.y -= this.self.chestHeight;
    this.distance = this.dir.length();
    if (this.distance > 1e-6) this.dir.divideScalar(this.distance);
  }
}
