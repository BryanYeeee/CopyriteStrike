import { Vector3 } from 'three';
import { yawFromDirection } from '../../../movement/states/common';
import { SOLIDS } from '../../../physics/collisionGroups';
import { createHit } from '../../../physics/PhysicsWorld';
import type { ButtonState } from '../../../input/actions';
import type { AbilityContext, AbilityStatus } from '../../types';
import type { ElementMove } from '../elementMove';
import { ELEMENT_TINT, selection } from '../ElementSelection';
import { AVATAR_ICONS } from '../icons';
import type { GesturePhase } from '../../PressGesture';
import { earthField } from './EarthField';
import type { Wall } from './Walls';

const AIM_RANGE = 60;
const eye = new Vector3();
const toWall = new Vector3();
const hit = createHit();

/** Earth's RMB: tap to send the aimed wall flying; hold to pull it overhead, release to throw. */
export class LaunchMove implements ElementMove {
  private readonly shown: AbilityStatus = {
    label: 'Launch Wall', cooldown: 0, active: false, icon: AVATAR_ICONS.earth, tint: ELEMENT_TINT.earth,
  };
  private windup: number | null = null;
  private target: Wall | null = null;
  private hauled: Wall | null = null;

  /** While it holds a wall this move keeps RMB, whatever element she is on. */
  captured(): boolean { return this.hauled !== null; }
  private kick = false;

  tick(ctx: AbilityContext, dt: number): void {
    const { walls, motion } = earthField(ctx);
    if (this.windup !== null) {
      this.windup += dt;
      if (this.windup >= walls.tuning.launchWindup - 1e-9) {
        this.windup = null;
        if (this.target?.phase === 'standing' || this.target?.phase === 'rising') motion.launch(this.target);
        this.target = null;
      }
    }
    const hauled = this.hauled;
    if (hauled) {
      if (hauled.phase === 'carried') selection(ctx).slow(walls.tuning.carryMove);
      // Thrown, broken, or gone.
      if (hauled.phase !== 'pulling' && hauled.phase !== 'carried') this.letGo(ctx);
    }
    this.shown.label = this.hauled ? 'Carry' : 'Launch Wall';
    this.shown.active = this.hauled !== null || this.windup !== null;
  }

  update(ctx: AbilityContext, phase: GesturePhase, button: Readonly<ButtonState>): void {
    const { motion } = earthField(ctx);
    if (this.hauled) {
      if (!button.held) motion.release(ctx, this.hauled);
      return;
    }
    if (this.windup !== null || (phase !== 'tap' && phase !== 'holdStart')) return;
    if (!ctx.gate.allows('secondary')) return;
    const wall = this.aimed(ctx);
    if (!wall) return;
    ctx.motor.face(yawFromDirection(wall.position.x - ctx.self.position.x, wall.position.z - ctx.self.position.z));
    if (phase === 'holdStart') {
      // Built up more than once, it is too big to lift.
      if (wall.stories > 2) return;
      this.hauled = wall;
      motion.pull(wall);
      ctx.gate.begin('wallCarry', () => this.drop(ctx));
      ctx.events.emit('ability:used', { ability: '4v4t4r.secondary', variant: 'wallPull' });
      return;
    }
    this.windup = 0;
    this.target = wall;
    this.kick = !this.kick;
    ctx.events.emit('ability:used', { ability: '4v4t4r.secondary', variant: this.kick ? 'wallKick' : 'wallPunch' });
  }

  /** Knocked loose: the kick is lost and a carried wall breaks where it is. A switch loses neither. */
  private drop(ctx: AbilityContext): void {
    this.windup = null;
    this.target = null;
    if (!this.hauled) return;
    const wall = this.hauled;
    if (wall.phase === 'pulling' || wall.phase === 'carried') earthField(ctx).walls.crumble(wall);
    this.letGo(ctx);
  }

  reset(): void {
    this.windup = null;
    this.target = this.hauled = null;
    this.kick = false;
  }

  status(): Readonly<AbilityStatus> { return this.shown; }

  private letGo(ctx: AbilityContext): void {
    const thrown = this.hauled?.phase === 'thrown';
    this.hauled = null;
    ctx.gate.end('wallCarry');
    if (!thrown) ctx.events.emit('ability:used', { ability: '4v4t4r.secondary', variant: 'wallDrop' });
  }

  /** The wall under the crosshair, else the one nearest the aim ray. */
  private aimed(ctx: AbilityContext): Wall | null {
    const { walls } = earthField(ctx);
    const under = walls.at(ctx.aim.collider);
    if (under && (under.phase === 'standing' || under.phase === 'rising')) return under;
    eye.copy(ctx.self.position).y += ctx.self.height * 0.8;
    let best: Wall | null = null;
    let closest = Math.cos((walls.tuning.launchAssist * Math.PI) / 180);
    for (const wall of walls.all) {
      if (wall.phase !== 'standing' && wall.phase !== 'rising') continue;
      // Judged at her eye height, not the slab's middle.
      toWall.copy(wall.position);
      toWall.y = Math.min(eye.y, wall.position.y + walls.height(wall) / 2);
      const distance = toWall.sub(eye).length();
      if (distance > AIM_RANGE) continue;
      toWall.divideScalar(distance);
      const facing = toWall.dot(ctx.aim.dir);
      if (facing < closest) continue;
      if (ctx.physics.raycast(eye, toWall, distance - 0.5, SOLIDS, hit) && hit.collider !== wall.box.handle) continue;
      closest = facing;
      best = wall;
    }
    return best;
  }
}
