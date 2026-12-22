import { Vector3 } from 'three';
import { areAllies } from '../../../combat/CombatWorld';
import { chestOf } from '../../../combat/hitTests';
import type { Combatant, HitSpec } from '../../../combat/types';
import type { ButtonState } from '../../../input/actions';
import { facingDirection, yawFromDirection } from '../../../movement/states/common';
import { SOLIDS } from '../../../physics/collisionGroups';
import { createHit } from '../../../physics/PhysicsWorld';
import type { AbilityContext, AbilityStatus } from '../../types';
import type { ElementMove } from '../elementMove';
import { ELEMENT_TINT, selection } from '../ElementSelection';
import { AVATAR_ICONS } from '../icons';
import type { GesturePhase } from '../../PressGesture';
import { earthField } from './EarthField';
import type { Wall } from './Walls';

const DOWN = new Vector3(0, -1, 0);
const PROBE = 12;
const hit = createHit();
const point = new Vector3();
const facing = new Vector3();
const out = new Vector3();
const lifted = new Vector3();
const chest = new Vector3();

/** Earth's LMB: a stomp, and a wall comes up where she aims. */
export class RaiseMove implements ElementMove {
  private readonly shown: AbilityStatus = {
    label: 'Raise Wall', cooldown: 0, active: false, icon: AVATAR_ICONS.earth, tint: ELEMENT_TINT.earth,
  };
  private windup: number | null = null;
  /** LMB has stayed down since this stomp began. */
  private holding = false;
  private wait = 0;
  /** The wall carrying her up, if one rose under her feet. */
  private elevator: Wall | null = null;

  tick(ctx: AbilityContext, dt: number): void {
    const field = earthField(ctx);
    const t = field.walls.tuning;
    this.wait = Math.max(0, this.wait - dt);
    if (this.windup !== null) {
      this.windup += dt;
      // Still held past the tap threshold: the wall is for her own feet.
      const under = this.holding && this.windup >= selection(ctx).tuning.hold - 1e-9;
      if (this.windup >= t.raiseWindup - 1e-9 && (under || !this.holding)) this.stomp(ctx, under);
    }
    this.ride(ctx);
    this.shown.label = `Raise Wall ${field.walls.count}/${t.wallMax}`;
    this.shown.active = this.windup !== null;
  }

  update(ctx: AbilityContext, _phase: GesturePhase, button: Readonly<ButtonState>): void {
    if (!button.pressed) this.holding &&= button.held;
    if (!button.pressed || this.windup !== null || this.wait > 1e-9) return;
    if (!ctx.gate.allows('primary') || !ctx.gate.allows('raise')) return;
    this.windup = 0;
    this.holding = true;
    ctx.motor.face(yawFromDirection(ctx.aim.dir.x, ctx.aim.dir.z));
    ctx.events.emit('ability:used', {
      ability: '4v4t4r.primary', variant: 'raise', duration: earthField(ctx).walls.tuning.raiseWindup,
    });
  }

  cancel(): void {
    this.windup = null;
  }

  reset(): void {
    this.windup = null;
    this.elevator = null;
    this.wait = 0;
  }

  status(): Readonly<AbilityStatus> { return this.shown; }

  /** The floor under the crosshair, or under where it points. */
  private aimGround(ctx: AbilityContext, reach: number): boolean {
    const aim = ctx.aim;
    facing.copy(aim.dir).setY(0);
    if (facing.lengthSq() < 1e-6) facingDirection(ctx.self.facingYaw, facing);
    facing.normalize();
    if (aim.target && aim.target.position.distanceTo(ctx.self.position) <= reach) {
      // Right under whoever she is looking at.
      point.copy(aim.target.position);
    } else if (aim.collider !== null && aim.point.distanceTo(ctx.self.position) <= reach) {
      const floor = ctx.physics.raycast(aim.origin, aim.dir, aim.distance + 0.05, SOLIDS, hit) && hit.normal.y >= 0.6;
      point.copy(aim.point);
      // A face: the floor just short of it.
      if (!floor) point.addScaledVector(aim.dir, -0.6);
    } else {
      point.copy(ctx.self.position).addScaledVector(aim.dir, reach);
      // Looking down past her reach must not start the probe under the floor.
      point.y = Math.max(point.y + ctx.self.height * 0.8, ctx.self.position.y);
    }
    point.y += 0.5;
    if (!ctx.physics.raycast(point, DOWN, PROBE, SOLIDS, hit)) return false;
    point.y -= hit.distance;
    return true;
  }

  /** The floor beneath her, the wall square to where she looks. */
  private ownGround(ctx: AbilityContext): boolean {
    facing.copy(ctx.aim.dir).setY(0);
    if (facing.lengthSq() < 1e-6) facingDirection(ctx.self.facingYaw, facing);
    facing.normalize();
    point.copy(ctx.self.position).y += 0.5;
    if (!ctx.physics.raycast(point, DOWN, PROBE, SOLIDS, hit)) return false;
    point.y -= hit.distance;
    return true;
  }

  private stomp(ctx: AbilityContext, under: boolean): void {
    const field = earthField(ctx);
    const { walls } = field;
    const t = walls.tuning;
    this.windup = null;
    this.wait = t.raiseInterval;
    field.stomped(ctx.self.position);
    // Held while standing on one of hers: that one grows instead.
    const beneath = under && ctx.motor.snapshot.grounded ? walls.at(ctx.motor.snapshot.groundCollider) : null;
    if (beneath) {
      if (walls.grow(beneath)) this.elevator = beneath;
      return;
    }
    if (!(under ? this.ownGround(ctx) : this.aimGround(ctx, t.wallReach))) return;
    const wall = walls.raise(point, facing);
    if (!wall) return;
    if (this.inFootprint(wall, ctx.self, t.wallWidth, t.wallThickness)) this.elevator = wall;
    for (const c of ctx.combat.all) {
      if (c.id === ctx.self.id || areAllies(ctx.self, c) || !this.inFootprint(wall, c, t.wallWidth, t.wallThickness)) continue;
      this.pop(ctx, wall, c);
    }
  }

  private inFootprint(wall: Wall, c: Combatant, width: number, thickness: number): boolean {
    const dx = c.position.x - wall.position.x;
    const dz = c.position.z - wall.position.z;
    const deep = dx * wall.facing.x + dz * wall.facing.z;
    const across = dz * wall.facing.x - dx * wall.facing.z;
    return Math.abs(deep) <= thickness / 2 + c.radius && Math.abs(across) <= width / 2 + c.radius
      && Math.abs(c.position.y - wall.ground) < 1.5;
  }

  /** Off the nearer face, and up. */
  private pop(ctx: AbilityContext, wall: Wall, c: Combatant): void {
    const t = earthField(ctx).walls.tuning;
    const deep = (c.position.x - wall.position.x) * wall.facing.x + (c.position.z - wall.position.z) * wall.facing.z;
    const near = deep >= 0 ? 1 : -1;
    out.copy(wall.facing).multiplyScalar(near);
    c.position.addScaledVector(out, t.wallThickness / 2 + c.radius + 0.05 - Math.abs(deep));
    const spec: HitSpec = {
      damage: t.raiseDamage, baseKnockback: 0, knockbackGrowth: 0, launchAngle: t.raiseAngle,
      fixedLaunch: t.raiseLaunch, stun: 0.5,
    };
    ctx.combat.dealHit(c, spec, out, ctx.self.id, '4v4t4r.raise', chestOf(c, chest));
  }

  /** She rides the top of a wall that rose under her, then is thrown on up. */
  private ride(ctx: AbilityContext): void {
    const wall = this.elevator;
    if (!wall) return;
    const { walls } = earthField(ctx);
    const t = walls.tuning;
    if (wall.phase === 'rising') {
      // Kept over the middle of the top, so she comes down on it again.
      lifted.copy(wall.position).y += walls.height(wall) / 2 + 0.05;
      ctx.motor.teleport(lifted);
      return;
    }
    this.elevator = null;
    if (wall.phase !== 'standing') return;
    // Kept over the middle of the top, so she comes down on it again.
      lifted.copy(wall.position).y += walls.height(wall) / 2 + 0.05;
    ctx.motor.teleport(lifted);
    ctx.motor.addVelocity(out.set(0, t.selfLift, 0));
    ctx.motor.requestState('air', { launched: true, powered: true });
  }
}
