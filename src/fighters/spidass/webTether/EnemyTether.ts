// A web stuck to an enemy: it drags them while held and reels them to Spidass on release
// (docs/spidass-kit.md §4). Not a movement state, so Spidass keeps moving normally.
import { Vector3 } from 'three';
import { chestOf } from '../../../combat/hitTests';
import type { Combatant, HitSpec, Reel, Tethered } from '../../../combat/types';
import { SOLIDS } from '../../../physics/collisionGroups';
import { createHit } from '../../../physics/PhysicsWorld';
import type { AbilityContext } from '../../types';
import { handPoint } from '../hands';
import type { WebTetherTuning } from './tuning';

export const TETHER_ID = 'spidass.webTether';

const _chest = new Vector3();
const _from = new Vector3();
const _dir = new Vector3();

export class EnemyTether {
  target: Combatant | null = null;
  /** Who is flying in after a release. */
  reeled: Combatant | null = null;
  private readonly reel: Reel = {
    point: new Vector3(), speed: 0, popUp: 0, stun: 0, timeLeft: 0,
  };
  private readonly line: Tethered = { point: new Vector3(), length: 0, holdDrag: 0 };
  private readonly ray = createHit();
  private readonly yankHit: HitSpec = {
    damage: 0, baseKnockback: 0, knockbackGrowth: 0, launchAngle: 0,
  };
  private context!: AbilityContext;

  constructor(
    private readonly tuning: WebTetherTuning,
    /** The line is gone: the button has to be pressed again. */
    private readonly onEnd: () => void,
  ) {}

  /** Webs the enemy nearest the crosshair, if there is one in reach. */
  tryAttach(ctx: AbilityContext): boolean {
    this.context = ctx;
    const t = this.tuning;
    const target = ctx.combat.findInCone(
      ctx.aim.origin, ctx.aim.dir, t.tetherTargetAngle, t.tetherRange, ctx.self.id, this.visible,
    );
    if (!target) return false;
    this.stopPull();
    this.target = target;
    this.line.length = this.hand(ctx).distanceTo(chestOf(target, _chest));
    this.hold(ctx);
    this.announce('attach');
    return true;
  }

  /** Call every tick while the line is out. */
  hold(ctx: AbilityContext): void {
    const target = this.target;
    if (!target) return;
    this.hand(ctx);
    if (this.line.point.distanceTo(chestOf(target, _chest)) > this.tuning.tetherBreakDistance) {
      this.release();
      return;
    }
    this.line.holdDrag = this.tuning.tetherHoldDrag;
    target.tether = this.line;
  }

  /** Let go: the target is hauled all the way to Spidass, faster from further off. */
  yank(ctx: AbilityContext): void {
    const target = this.target;
    if (!target) return;
    const t = this.tuning;
    this.yankHit.damage = t.yankDamage;
    _dir.copy(ctx.motor.snapshot.position).sub(target.position);
    this.reel.speed = t.yankSpeed + t.yankSpeedPerMetre * _dir.length();
    this.reel.popUp = t.yankPopUp;
    this.reel.stun = t.yankStun;
    this.reel.timeLeft = t.yankMaxTime;
    this.yankHit.fixedLaunch = this.reel.speed;
    this.announce('yank');
    this.release();
    ctx.combat.dealHit(
      target, this.yankHit, _dir, ctx.self.id, TETHER_ID, chestOf(target, _chest),
    );
    target.reel = this.reel;
    this.reeled = target;
    this.pull(ctx);
  }

  /** Call every tick: the reel chases Spidass until it ends or something else hits them. */
  pull(ctx: AbilityContext): void {
    const target = this.reeled;
    if (!target) return;
    if (target.reel !== this.reel) {
      this.reeled = null;
      return;
    }
    const { position, facingYaw } = ctx.motor.snapshot;
    _dir.copy(target.position).sub(position).setY(0);
    if (_dir.lengthSq() < 1e-6) _dir.set(-Math.sin(facingYaw), 0, -Math.cos(facingYaw));
    this.reel.point.copy(position)
      .addScaledVector(_dir.normalize(), this.tuning.yankStopDistance);
  }

  release(): void {
    if (!this.target) return;
    this.target.tether = null;
    this.target = null;
    this.onEnd();
  }

  private stopPull(): void {
    if (this.reeled?.reel === this.reel) this.reeled.reel = null;
    this.reeled = null;
  }

  /** Puts the line's end in the right hand. */
  private hand(ctx: AbilityContext): Vector3 {
    const { position, facingYaw } = ctx.motor.snapshot;
    return handPoint(position, facingYaw, ctx.def.body.standingHeight, 'R', this.line.point);
  }

  private readonly visible = (c: Combatant): boolean => {
    const { motor, def, physics, combat } = this.context;
    _from.copy(motor.snapshot.position).y += def.body.tetherOrigin;
    chestOf(c, _dir).sub(_from);
    const distance = _dir.length();
    if (distance < 1e-6) return true;
    _dir.divideScalar(distance);
    return combat.sightDistance(_from, _dir, distance) >= distance
      && !physics.raycast(_from, _dir, distance, SOLIDS, this.ray);
  };

  private announce(variant: string): void {
    const { x, y, z } = chestOf(this.target!, _chest);
    this.context.events.emit('ability:used', { ability: TETHER_ID, variant, x, y, z });
  }
}
