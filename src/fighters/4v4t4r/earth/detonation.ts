// Fire in a wall: it bursts into a blast and a fan of flaming rocks. No randomness.
import { Vector3 } from 'three';
import { blastDamage } from '../../../combat/blast';
import { areAllies } from '../../../combat/CombatWorld';
import { chestOf } from '../../../combat/hitTests';
import type { ProjectileKind } from '../../../combat/Projectiles';
import type { HitSpec } from '../../../combat/types';
import { SOLIDS } from '../../../physics/collisionGroups';
import { createHit } from '../../../physics/PhysicsWorld';
import type { AbilityContext } from '../../types';
import { applyBurn } from '../fire/burn';
import { selection } from '../ElementSelection';
import type { Wall, Walls } from './Walls';

export const ROCK_KIND = '4v4t4r.rock';
const GOLDEN = 2.39996;
const DEG = Math.PI / 180;
const at = new Vector3();
const away = new Vector3();
const side = new Vector3();
const up = new Vector3();
const dir = new Vector3();
const chest = new Vector3();
const hit = createHit();
const carried = new Vector3();

export function rockKind(ctx: AbilityContext): ProjectileKind {
  const t = () => selection(ctx).earth;
  return {
    id: ROCK_KIND, fireLight: 5,
    radius: 0.5,
    straightTime: 0,
    gravity: 14,
    lifetime: 2.5,
    hit: {
      get damage() { return t().rockDamage; },
      baseKnockback: 9,
      knockbackGrowth: 6,
      launchAngle: 35,
    },
    splat: false,
    // Drawn by EarthView, as rocks on fire.
    look: 'hidden',
    tint: 0xff8a2a,
    onImpact: (_p, _point, _normal, target) => {
      if (target) applyBurn(ctx, selection(ctx).fire, target.id);
    },
  };
}

/** Launched or thrown: it goes up much harder. */
export function isMoving(wall: Wall): boolean {
  return wall.phase === 'lifting' || wall.phase === 'flying' || wall.phase === 'thrown';
}

/** `shot` is the way the fire was travelling; the rocks fly on, out of the far side. */
export function detonateWall(ctx: AbilityContext, walls: Walls, wall: Wall, shot: Vector3, rock: ProjectileKind): void {
  const t = walls.tuning;
  at.copy(wall.position);
  const boost = isMoving(wall) ? t.movingBlast : 1;
  const radius = t.blastRadius * boost;
  const half = walls.height(wall) / 2;
  const low = at.y - half;
  // The rocks keep some of the wall's flight.
  carried.copy(wall.velocity).multiplyScalar(boost > 1 ? 0.45 : 0);
  away.set(0, 0, 1).applyQuaternion(wall.rotation);
  // The slab's thin axis, pointing the way the shot was going.
  if (Math.abs(away.y) > 0.9) away.copy(shot);
  if (away.dot(shot) < 0) away.negate();
  away.normalize();
  walls.free(wall);
  const spec: HitSpec = {
    damage: 0, baseKnockback: 16 * boost, knockbackGrowth: 14 * boost, launchAngle: 50,
  };
  for (const c of ctx.combat.all) {
    if (c.id === ctx.self.id || areAllies(ctx.self, c)) continue;
    chestOf(c, chest);
    // From the nearest height of the slab, so a tall wall still reaches the ground.
    at.y = Math.max(low + 0.5, Math.min(low + half * 2, chest.y));
    const distance = dir.copy(chest).sub(at).length();
    const reach = Math.max(0, distance - c.radius);
    if (reach > radius) continue;
    if (distance > 1e-5 && ctx.physics.raycast(at, dir.divideScalar(distance), distance, SOLIDS, hit)) continue;
    spec.damage = blastDamage(reach, radius, t.blastDamage * boost, 0.35);
    dir.setY(0);
    if (dir.lengthSq() < 1e-6) dir.copy(away);
    ctx.combat.dealHit(c, spec, dir.normalize(), ctx.self.id, '4v4t4r.wallBlast', chest);
    applyBurn(ctx, selection(ctx).fire, c.id);
  }
  at.y = low + half;
  side.set(-away.z, 0, away.x);
  if (side.lengthSq() < 1e-6) side.set(1, 0, 0);
  side.normalize();
  up.crossVectors(side, away);
  const count = Math.min(48, Math.round(t.rockCount * boost));
  const inner = Math.round(count * 0.7);
  for (let i = 0; i < count; i++) {
    const spread = i < inner ? (55 * (i + 0.5)) / inner : 62 + (25 * (i - inner)) / Math.max(1, count - inner);
    const around = i * GOLDEN;
    dir.copy(away).multiplyScalar(Math.cos(spread * DEG))
      .addScaledVector(side, Math.sin(spread * DEG) * Math.cos(around))
      .addScaledVector(up, Math.sin(spread * DEG) * Math.sin(around));
    // Nothing is thrown into the floor.
    if (dir.y < 0) dir.y *= -0.5;
    dir.normalize();
    const speed = t.rockSpeedMin + (t.rockSpeedMax - t.rockSpeedMin) * ((i * 0.618) % 1);
    chest.copy(at).addScaledVector(dir, 0.5);
    ctx.projectiles.spawn(rock, chest, dir.multiplyScalar(speed).add(carried), ctx.self.id);
  }
  ctx.events.emit('combat:explosion', { x: at.x, y: at.y, z: at.z, radius: radius * 0.75 });
}
