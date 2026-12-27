// Who a stroke reaches (docs/characters/f-and-j.md §7.2): everyone in an arc, from its striker.
import { MathUtils, Vector3 } from 'three';
import { areAllies } from '../../../combat/CombatWorld';
import type { Combatant } from '../../../combat/types';
import { SOLIDS } from '../../../physics/collisionGroups';
import { createHit } from '../../../physics/PhysicsWorld';
import type { AbilityContext } from '../../types';
import { SIZE } from '../duo/formation';

/** Where J's arms reach from. */
export const SHOULDER_HEIGHT = 0.8 * SIZE;

const _point = new Vector3();
const _to = new Vector3();
const _wall = createHit();

/** The spot on `c` nearest to the striker's height. */
export function bodyPoint(c: Combatant, height: number, out: Vector3): Vector3 {
  out.copy(c.position).y += MathUtils.clamp(height - c.position.y, c.radius, Math.max(c.radius, c.height - c.radius));
  return out;
}

/** Distance to `c` if it can be struck from `origin`, else Infinity. */
export function reachTo(ctx: AbilityContext, c: Combatant, origin: Vector3, reach: number): number {
  if (c === ctx.self || areAllies(ctx.self, c)) return Infinity;
  bodyPoint(c, origin.y, _point);
  _to.subVectors(_point, origin);
  const distance = _to.length();
  if (distance > reach + c.radius) return Infinity;
  if (distance > 1e-6 && ctx.physics.raycast(origin, _to.divideScalar(distance), distance, SOLIDS, _wall)) return Infinity;
  return distance;
}

/** Whoever is under the crosshair, or the nearest to it within `assist` degrees. `eye`: where the range is measured from. */
export function pick(ctx: AbilityContext, eye: Vector3, range: number, assist: number): Combatant | null {
  const fair = (c: Combatant): boolean => reachTo(ctx, c, eye, range) < Infinity;
  const { target, origin, dir } = ctx.aim;
  if (target && fair(target)) return target;
  return ctx.combat.findInCone(origin, dir, assist, range, ctx.self.id, fair);
}

/** Whether `c` stands in the last `zone` metres of the reach. */
export function atTip(c: Combatant, origin: Vector3, reach: number, zone: number): boolean {
  return bodyPoint(c, origin.y, _point).distanceTo(origin) >= reach - zone;
}

/** Whether `c` is within `arc` degrees either side of `dir`, seen from above. */
export function inArc(c: Combatant, origin: Vector3, dir: Vector3, arc: number): boolean {
  const x = c.position.x - origin.x, z = c.position.z - origin.z;
  const flat = Math.hypot(x, z);
  if (flat <= c.radius) return true; // on top of the striker
  const along = (x * dir.x + z * dir.z) / (flat * Math.hypot(dir.x, dir.z));
  return along >= Math.cos(MathUtils.degToRad(arc)) - 1e-9;
}

/** Everyone the stroke hits, nearest first. Fills and returns `out`. */
export function sweep(
  ctx: AbilityContext, origin: Vector3, dir: Vector3, reach: number, arc: number, out: Combatant[],
): Combatant[] {
  out.length = 0;
  let nearest = Infinity;
  for (const c of ctx.combat.all) {
    if (!inArc(c, origin, dir, arc)) continue;
    const distance = reachTo(ctx, c, origin, reach);
    if (distance === Infinity) continue;
    out.push(c);
    if (distance >= nearest) continue;
    nearest = distance;
    out[out.length - 1] = out[0]!;
    out[0] = c;
  }
  return out;
}
