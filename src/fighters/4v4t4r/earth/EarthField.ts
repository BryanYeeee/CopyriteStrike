// Her walls on the field: ticked every tick whatever element she holds, and drawn.
import { Quaternion, Vector3 } from 'three';
import type { AbilityContext, AbilityModule, PresentContext } from '../../types';
import { selection } from '../ElementSelection';
import type { Projectiles } from '../../../combat/Projectiles';
import { detonateWall, isMoving, rockKind } from './detonation';
import { EarthView } from './EarthView';
import { Walls } from './Walls';
import { WallMotion } from './wallMotion';

export const EARTH_ID = '4v4t4r.walls';
/** Shot kinds that set a wall off. */
const FIRE_KINDS = new Set(['4v4t4r.punch', '4v4t4r.fireball', '4v4t4r.fireBolt', '4v4t4r.mouthFire', '4v4t4r.flame']);

export class EarthField implements AbilityModule {
  readonly id = EARTH_ID;
  private readonly view = new EarthView();
  readonly visual = this.view.root;
  walls!: Walls;
  motion!: WallMotion;
  private projectiles!: Projectiles;

  init(ctx: AbilityContext): void {
    const rock = rockKind(ctx);
    this.projectiles = ctx.projectiles;
    this.walls = new Walls(ctx.physics, ctx.combat, selection(ctx).earth, (kind) => FIRE_KINDS.has(kind));
    this.walls.onBurn = (wall, dir) => {
      // It comes apart as it goes up.
      this.view.crumble(wall, this.walls.tuning);
      const t = this.walls.tuning;
      const boost = isMoving(wall) ? t.movingBlast : 1;
      this.view.explode(wall.position, t.blastRadius * boost, boost);
      detonateWall(ctx, this.walls, wall, dir, rock);
    };
    this.walls.onCrumble = (wall) => this.view.crumble(wall, this.walls.tuning);
    this.motion = new WallMotion(this.walls);
  }

  fixedUpdate(ctx: AbilityContext, _button: unknown, dt: number): void {
    this.walls.tick(dt);
    this.motion.tick(ctx, dt);
    this.catchFire(ctx);
  }

  /** A wall on the move is easy to set off: a fire shot only has to come close. */
  private catchFire(ctx: AbilityContext): void {
    const t = this.walls.tuning;
    for (const p of ctx.projectiles.all) {
      if (!p.alive || p.ownerId !== ctx.self.id || !FIRE_KINDS.has(p.kind.id)) continue;
      for (const wall of this.walls.all) {
        if (!isMoving(wall)) continue;
        inverse.copy(wall.rotation).invert();
        local.copy(p.position).sub(wall.position).applyQuaternion(inverse);
        const x = Math.max(0, Math.abs(local.x) - t.wallWidth / 2);
        const y = Math.max(0, Math.abs(local.y) - this.walls.height(wall) / 2);
        const z = Math.max(0, Math.abs(local.z) - t.wallThickness / 2);
        if (Math.hypot(x, y, z) > NEAR_MISS) continue;
        ctx.projectiles.end(p);
        toWall.copy(p.velocity).normalize();
        this.walls.onBurn(wall, toWall);
        break;
      }
    }
  }

  stomped(at: Vector3): void {
    this.view.stomp(at);
  }

  /** True if the collider is one of her walls, now gone up in flames. */
  detonate(_ctx: AbilityContext, handle: number, dir: Vector3): boolean {
    const wall = this.walls.at(handle);
    if (!wall) return false;
    this.walls.onBurn(wall, dir);
    return true;
  }

  /** A ring of fire passing `radius` out from `center`. */
  ringSweep(ctx: AbilityContext, center: Vector3, radius: number, height: number): void {
    const t = this.walls.tuning;
    if (!t.ringsDetonate) return;
    for (const wall of this.walls.all) {
      if (wall.phase !== 'rising' && wall.phase !== 'standing' && wall.phase !== 'flying') continue;
      if (wall.position.y - this.walls.height(wall) / 2 > center.y + height
        || wall.position.y + this.walls.height(wall) / 2 < center.y) continue;
      // The nearest point of the wall's footprint.
      const ax = -wall.facing.z;
      const az = wall.facing.x;
      const dx = center.x - wall.position.x;
      const dz = center.z - wall.position.z;
      const along = Math.max(-t.wallWidth / 2, Math.min(t.wallWidth / 2, dx * ax + dz * az));
      if (Math.hypot(dx - ax * along, dz - az * along) - t.wallThickness / 2 > radius) continue;
      toWall.set(wall.position.x - center.x, 0, wall.position.z - center.z);
      if (toWall.lengthSq() < 1e-6) toWall.set(ctx.aim.dir.x, 0, ctx.aim.dir.z);
      this.walls.onBurn(wall, toWall.normalize());
    }
  }

  present(_ctx: PresentContext, frameDt: number): void {
    this.view.update(this.walls, frameDt);
    this.view.rocks(this.projectiles, frameDt);
  }

  reset(): void {
    this.walls.clear();
    this.view.reset();
  }

  dispose(): void {
    this.walls.clear();
    this.view.dispose();
  }

}

const toWall = new Vector3();
const local = new Vector3();
const inverse = new Quaternion();
/** How close a fire shot must pass a moving wall (m). */
const NEAR_MISS = 1.5;

export function earthField(ctx: AbilityContext): EarthField {
  return ctx.module<EarthField>(EARTH_ID)!;
}
