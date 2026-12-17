// Walls on the move: launched, pulled overhead, carried and thrown.
import { Matrix4, Quaternion, Vector3 } from 'three';
import { areAllies } from '../../../combat/CombatWorld';
import { chestOf } from '../../../combat/hitTests';
import type { Combatant, HitSpec } from '../../../combat/types';
import { SOLIDS } from '../../../physics/collisionGroups';
import { createHit } from '../../../physics/PhysicsWorld';
import type { AbilityContext } from '../../types';
import { selection } from '../ElementSelection';
import type { Wall, Walls } from './Walls';

/** The thrown slab flies flat this long before it drops (s). */
const THROW_STRAIGHT = 0.3;
/** Flat over her head: its height runs left-right and its width front-back. */
const FLAT = new Quaternion().setFromRotationMatrix(
  new Matrix4().makeBasis(new Vector3(0, 0, 1), new Vector3(1, 0, 0), new Vector3(0, 1, 0)));
const UP = new Vector3(0, 1, 0);
const hit = createHit();
const dir = new Vector3();
const goal = new Vector3();
const local = new Vector3();
const chest = new Vector3();
const inverse = new Quaternion();
const turn = new Quaternion();

/** Stone armour moves stone faster. */
function haste(ctx: AbilityContext): number {
  const chosen = selection(ctx);
  return chosen.effective === 'earth' ? chosen.stanceTuning.armourWalls : 1;
}

export class WallMotion {
  private readonly launched: HitSpec;
  private readonly thrown: HitSpec;
  /** Released during the pull: throw it as soon as it arrives. */
  private throwQueued = false;

  constructor(private readonly walls: Walls) {
    const t = walls.tuning;
    const spec = (damage: () => number, angle: () => number): HitSpec => ({
      get damage() { return damage(); },
      get baseKnockback() { return t.launchKnockback; },
      get knockbackGrowth() { return t.launchGrowth; },
      get launchAngle() { return angle(); },
    });
    this.launched = spec(() => t.launchDamage, () => t.launchAngle);
    this.thrown = spec(() => t.throwDamage, () => t.throwAngle);
  }

  launch(wall: Wall): void {
    // In flight it hits by its own test; as a solid it would shove her into whatever she stands on.
    wall.box.ghost();
    this.walls.enter(wall, 'lifting');
  }

  /** It comes loose and flies to her hands. */
  pull(wall: Wall): void {
    this.throwQueued = false;
    this.walls.soften(wall);
    this.walls.enter(wall, 'pulling');
  }

  release(ctx: AbilityContext, wall: Wall): void {
    if (wall.phase === 'pulling') this.throwQueued = true;
    else if (wall.phase === 'carried') this.throw(ctx, wall);
  }

  tick(ctx: AbilityContext, dt: number): void {
    const t = this.walls.tuning;
    for (const wall of this.walls.all) {
      if (wall.phase === 'lifting') {
        wall.position.y += (t.launchLift / t.launchLiftTime) * dt;
        wall.box.move(wall.position);
        if (wall.age < t.launchLiftTime) continue;
        wall.velocity.copy(wall.facing).multiplyScalar(t.launchSpeed * haste(ctx));
        this.walls.enter(wall, 'flying');
      } else if (wall.phase === 'flying') {
        this.fly(ctx, wall, this.launched, dt);
        if (wall.phase === 'flying' && wall.age >= t.launchLife) this.walls.crumble(wall);
      } else if (wall.phase === 'thrown') {
        if (wall.age > THROW_STRAIGHT) wall.velocity.y -= t.throwGravity * dt;
        this.fly(ctx, wall, this.thrown, dt);
        if (wall.phase === 'thrown' && wall.age >= t.throwLife) this.walls.crumble(wall);
      } else if (wall.phase === 'pulling') {
        this.drawIn(ctx, wall, dt);
      } else if (wall.phase === 'carried') {
        this.carryPoint(ctx, wall.position);
        wall.rotation.setFromAxisAngle(UP, ctx.self.facingYaw).multiply(FLAT);
      }
    }
  }

  private carryPoint(ctx: AbilityContext, out: Vector3): Vector3 {
    out.copy(ctx.self.position);
    out.y += ctx.self.height + 0.4 + this.walls.tuning.wallThickness / 2;
    return out;
  }

  private drawIn(ctx: AbilityContext, wall: Wall, dt: number): void {
    const t = this.walls.tuning;
    if (wall.age < t.pullWiggle / haste(ctx)) return;
    this.carryPoint(ctx, goal);
    const distance = dir.copy(goal).sub(wall.position).length();
    const step = t.pullSpeed * haste(ctx) * dt;
    turn.setFromAxisAngle(UP, ctx.self.facingYaw).multiply(FLAT);
    wall.rotation.rotateTowards(turn, Math.PI * 2 * dt);
    if (distance <= step) {
      wall.position.copy(goal);
      wall.rotation.copy(turn);
      this.walls.enter(wall, 'carried');
      ctx.events.emit('ability:used', { ability: '4v4t4r.secondary', variant: 'wallCarry' });
      if (this.throwQueued) this.throw(ctx, wall);
      return;
    }
    dir.divideScalar(distance);
    if (ctx.physics.raycast(wall.position, dir, step, SOLIDS, hit)) {
      this.walls.crumble(wall);
      return;
    }
    wall.position.addScaledVector(dir, step);
  }

  private throw(ctx: AbilityContext, wall: Wall): void {
    const t = this.walls.tuning;
    dir.copy(ctx.aim.point).sub(wall.position);
    if (dir.dot(ctx.aim.dir) <= 0) dir.copy(ctx.aim.dir);
    dir.normalize();
    wall.velocity.copy(dir).multiplyScalar(t.throwSpeed * haste(ctx));
    wall.rotation.setFromAxisAngle(UP, Math.atan2(-dir.x, -dir.z)).multiply(FLAT);
    this.walls.enter(wall, 'thrown');
    this.walls.solidify(wall);
    wall.box.ghost();
    ctx.events.emit('ability:used', { ability: '4v4t4r.secondary', variant: 'wallThrow' });
  }

  /** One tick of flight: an enemy or a solid ends it. */
  private fly(ctx: AbilityContext, wall: Wall, spec: HitSpec, dt: number): void {
    const step = dir.copy(wall.velocity).length() * dt;
    if (step <= 0) return;
    dir.normalize();
    const moved = wall.box.travel(wall.position, wall.rotation, dir, step, hit, true);
    const blocked = hit.collider !== null;
    wall.position.addScaledVector(dir, moved);
    wall.box.move(wall.position);
    for (const c of ctx.combat.all) {
      if (c.id === ctx.self.id || areAllies(ctx.self, c) || !this.touches(wall, c)) continue;
      dir.copy(wall.velocity).setY(0).normalize();
      ctx.combat.dealHit(c, spec, dir, ctx.self.id, '4v4t4r.wall', chestOf(c, chest));
      this.walls.crumble(wall);
      return;
    }
    if (blocked) this.walls.crumble(wall);
  }

  /** Three points up the capsule against the slab, in the slab's own frame. */
  private touches(wall: Wall, c: Combatant): boolean {
    const t = this.walls.tuning;
    inverse.copy(wall.rotation).invert();
    for (let i = 0; i < 3; i++) {
      local.copy(c.position).sub(wall.position);
      local.y += c.radius + ((c.height - 2 * c.radius) * i) / 2;
      local.applyQuaternion(inverse);
      const x = Math.max(0, Math.abs(local.x) - t.wallWidth / 2);
      const y = Math.max(0, Math.abs(local.y) - this.walls.height(wall) / 2);
      const z = Math.max(0, Math.abs(local.z) - t.wallThickness / 2);
      if (Math.hypot(x, y, z) <= c.radius + 0.1) return true;
    }
    return false;
  }
}
