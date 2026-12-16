import { Quaternion, Vector3 } from 'three';
import type { ButtonState } from '../../input/actions';
import { createHit } from '../../physics/PhysicsWorld';
import { TemporaryBox } from '../../physics/TemporaryBox';
import { SOLIDS } from '../../physics/collisionGroups';
import type { AbilityContext } from '../types';
import type { GesturePhase } from './PressGesture';
import { selection } from './ElementSelection';
import { WallView } from './vfx/WallView';
import { wallSection, type WallTuning } from './tuning';

const surface = createHit();
const contact = createHit();
const down = new Vector3(0, -1, 0);
const up = new Vector3(0, 1, 0);
const clearance = 0.04;

interface Push {
  handle: number;
  direction: Vector3;
  blocked: boolean;
}

export class WallAbility {
  readonly view = new WallView();
  private readonly box: TemporaryBox;
  private readonly center = new Vector3();
  private readonly rotation = new Quaternion();
  private readonly size = new Vector3();
  private readonly t: WallTuning;
  private push?: Push;
  private unregister?: () => void;
  private generation = 0;
  private metal = false;
  private health = 0;
  private maxHealth = 0;

  constructor(private readonly ctx: AbilityContext) {
    this.t = ctx.tuning.register(wallSection, { owner: ctx.def.id });
    this.box = new TemporaryBox(ctx.physics);
  }

  get active(): boolean { return this.box.handle !== null; }

  private get aimed(): boolean {
    return this.active && this.ctx.aim.collider === this.box.handle;
  }

  private edit(fn: () => void): void {
    const generation = this.generation;
    this.ctx.physics.queueEdit(() => {
      if (generation === this.generation) fn();
    });
  }

  place(metal: boolean): void {
    const { aim, physics } = this.ctx;
    const t = this.t;
    const size = new Vector3(t.width, t.height, t.thickness);
    const center = aim.origin.clone();
    const facing = aim.dir.clone().setY(0).normalize();
    // Look past our previous wall so an immediate recast can reposition it.
    const range = this.aimed ? this.ctx.combat.aimRange : aim.distance;
    if (physics.raycast(aim.origin, aim.dir, range + 0.001, SOLIDS, surface, this.box.handle)) {
      center.addScaledVector(aim.dir, surface.distance);
      const normal = surface.normal;
      if (Math.abs(normal.y) < 0.7) facing.copy(normal).setY(0).normalize().negate();
      // Offset by the projected half-size so the slab sits flush against the surface.
      const extent = Math.abs(normal.y) * size.y + Math.abs(normal.dot(facing)) * size.z
        + Math.abs(normal.x * facing.z - normal.z * facing.x) * size.x;
      center.addScaledVector(normal, extent / 2 + clearance);
    } else if (aim.target) {
      center.copy(aim.point).addScaledVector(facing, -size.z / 2 - clearance);
    } else {
      center.addScaledVector(aim.dir, t.offset);
    }
    if (physics.raycast(center, down, size.y / 2 + clearance, SOLIDS, surface, this.box.handle)) {
      center.y += size.y / 2 + clearance - surface.distance;
    }
    const rotation = new Quaternion().setFromAxisAngle(up, Math.atan2(-facing.x, -facing.z));
    this.edit(() => {
      // TemporaryBox checks occupancy before it replaces the previous collider.
      if (!this.box.place(center, size, rotation)) return;
      this.unregister?.();
      this.center.copy(center);
      this.rotation.copy(rotation);
      this.size.copy(size);
      this.metal = metal;
      this.health = this.maxHealth = t.health;
      const handle = this.box.handle!;
      this.unregister = this.ctx.combat.registerBreakable(handle, damage => this.edit(() => {
        if (this.box.handle === handle) this.damage(damage);
      }));
    });
  }

  private damage(amount: number): void {
    this.health -= amount;
    if (this.health > 1e-6) return;
    this.unregister?.();
    this.unregister = undefined;
    this.box.remove();
  }

  private beginPush(): Push {
    const direction = this.center.clone().sub(this.ctx.self.position).setY(0);
    if (direction.lengthSq() < 0.01) direction.copy(this.ctx.aim.dir);
    return { handle: this.box.handle!, direction: direction.normalize(), blocked: false };
  }

  control(button: Readonly<ButtonState>, phase: GesturePhase, dt: number): boolean {
    if (selection(this.ctx).element !== 'earth' || phase === 'cancel') {
      this.push = undefined;
      return false;
    }
    if (button.pressed) this.push = this.aimed ? this.beginPush() : undefined;
    const push = this.push;
    if (!push) return false;
    if (phase === 'tap' && this.aimed) {
      this.edit(() => this.move(push, this.t.earthShove, 0));
    } else if ((phase === 'holdStart' || phase === 'held') && !push.blocked && push.handle === this.box.handle) {
      this.edit(() => this.move(push, this.t.speed * dt, dt));
    }
    if (!button.held) this.push = undefined;
    return true;
  }

  airShove(power: number): boolean {
    if (!this.aimed || this.metal) return false;
    const push = this.beginPush();
    this.edit(() => this.move(push, this.t.airShove + power * this.t.windBonus, 0));
    return true;
  }

  private move(push: Push, length: number, dt: number): void {
    if (push.handle !== this.box.handle || push.blocked) return;
    const distance = this.box.travel(this.center, this.rotation, push.direction, length, contact);
    if (distance < length) {
      const actor = this.ctx.combat.all.find(c => c !== this.ctx.self && c.colliderHandle === contact.collider);
      if (actor) this.ctx.combat.push(actor, push.direction, 8);
      else push.blocked = true;
    }
    if (distance <= 0) return;
    this.center.addScaledVector(push.direction, distance);
    this.box.move(this.center);
    this.damage(this.maxHealth * dt * (distance / length) / this.t.movingLifetime);
  }

  present(): void {
    this.view.visible = this.active;
    if (this.active) this.view.sync(this.center, this.rotation, this.size, this.metal, this.health / this.maxHealth);
  }

  reset(): void {
    this.generation++;
    this.push = undefined;
    this.unregister?.();
    this.unregister = undefined;
    this.box.remove();
    this.view.visible = false;
  }

  dispose(): void {
    this.reset();
    this.view.dispose();
  }
}
