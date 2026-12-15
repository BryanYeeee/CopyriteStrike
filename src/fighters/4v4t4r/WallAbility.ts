import { BoxGeometry, Mesh, MeshStandardMaterial, Quaternion, Vector3 } from 'three';
import { createHit } from '../../physics/PhysicsWorld';
import { TemporaryBox } from '../../physics/TemporaryBox';
import { SOLIDS } from '../../physics/collisionGroups';
import type { AbilityContext } from '../types';
import { PressGesture } from './PressGesture';
import { selection } from './ElementSelection';
import { wallSection, type WallTuning } from './tuning';

const groundHit = createHit();
const wallContact = createHit();
const down = new Vector3(0, -1, 0);
const up = new Vector3(0, 1, 0);
const point = new Vector3();
const candidate = new Vector3();
const direction = new Vector3();
const size = new Vector3();
const turn = new Quaternion();

export class WallAbility {
  readonly view = new Mesh(new BoxGeometry(), new MeshStandardMaterial({ color: 0x735a44, roughness: 0.92 }));
  private readonly combo = new PressGesture();
  private aimed: number | null = null;
  private box: TemporaryBox;
  private t: WallTuning;
  private readonly center = new Vector3();
  private readonly rotation = new Quaternion();
  private readonly dimensions = new Vector3();
  private remaining = 0;
  private generation = 0;
  private cooldown = 0;
  private metal = false;

  constructor(private readonly ctx: AbilityContext) {
    this.t = ctx.tuning.register(wallSection, { owner: ctx.def.id });
    this.box = new TemporaryBox(ctx.physics);
    this.view.visible = false;
    this.view.castShadow = this.view.receiveShadow = true;
  }

  get cooldownShare(): number { return this.cooldown / this.t.cooldown; }
  get active(): boolean { return this.remaining > 0; }

  tick(dt: number, threshold: number): void {
    this.cooldown = Math.max(0, this.cooldown - dt);
    if (this.remaining > 0) {
      this.remaining -= dt;
      if (this.remaining <= 0) this.remove();
    }
    const mode = selection(this.ctx);
    const button = this.ctx.buttons.get('primary');
    const aimed = this.ctx.aim.collider;
    const home = aimed !== null && aimed === this.box.handle;
    if (button.pressed) this.aimed = mode.element === 'earth' && home ? aimed : null;
    const phase = this.combo.update(button, threshold, mode.revision);
    if (phase !== 'tap') return;
    if (mode.element === 'earth' && home && this.aimed === aimed) {
      this.ctx.buttons.claim('primary');
      this.queueShove(this.t.earthShove);
    }
    this.aimed = null;
  }

  place(metal: boolean): void {
    if (this.cooldown > 0) return;
    const ctx = this.ctx;
    direction.copy(ctx.aim.dir).setY(0);
    if (direction.lengthSq() < 1e-6) return;
    direction.normalize();
    const origin = ctx.self.position.clone();
    const aim = direction.clone();
    const generation = this.generation;
    ctx.physics.queueEdit(() => {
      if (this.generation === generation) this.placeAt(origin, aim, metal);
    });
  }

  private placeAt(origin: Vector3, dir: Vector3, metal: boolean): void {
    const { physics } = this.ctx;
    const t = this.t;
    point.copy(origin).y += this.ctx.self.height * 0.7;
    if (physics.raycast(point, dir, t.offset, SOLIDS, groundHit, this.box.handle)) return;
    point.copy(origin).addScaledVector(dir, t.offset);
    point.y += 1;
    if (!physics.raycast(point, down, 3, SOLIDS, groundHit, this.box.handle) || groundHit.normal.y < 0.75) return;
    point.y += (t.height / 2 + 0.04) - groundHit.distance;
    size.set(t.width, t.height, t.thickness);
    turn.setFromAxisAngle(up, Math.atan2(-dir.x, -dir.z));
    if (!this.box.place(point, size, turn)) return;
    this.generation++;
    this.center.copy(point);
    this.rotation.copy(turn);
    this.dimensions.copy(size);
    this.metal = metal;
    this.cooldown = t.cooldown;
    this.remaining = t.duration * (metal ? 0.5 : 1);
  }

  airShove(): boolean {
    if (this.metal || this.ctx.aim.collider === null || this.ctx.aim.collider !== this.box.handle) return false;
    this.queueShove(this.t.airShove);
    return true;
  }

  private queueShove(length: number): void {
    const generation = this.generation;
    this.ctx.physics.queueEdit(() => {
      if (generation === this.generation && this.active) this.shove(length);
    });
  }

  private shove(length: number): void {
    const { physics, combat, self } = this.ctx;
    direction.copy(this.center).sub(self.position).setY(0).normalize();
    const distance = this.box.travel(this.center, this.rotation, direction, length, wallContact);
    let supportedDistance = 0;
    while (supportedDistance + 0.05 < distance) {
      const step = Math.min(distance, supportedDistance + 0.25);
      candidate.copy(this.center).addScaledVector(direction, step);
      point.copy(candidate).y -= this.dimensions.y / 2 - 0.03;
      if (!physics.raycast(point, down, 0.25, SOLIDS, groundHit, this.box.handle) || groundHit.normal.y <= 0.75) break;
      supportedDistance = step;
    }
    if (supportedDistance + 0.05 >= distance && wallContact.collider !== null) {
      const actor = combat.all.find((target) => target !== self && target.colliderHandle === wallContact.collider);
      if (actor) combat.push(actor, direction, 8);
    }
    if (supportedDistance > 0) {
      this.center.addScaledVector(direction, supportedDistance);
      this.box.move(this.center);
    }
  }

  present(): void {
    this.view.visible = this.active;
    if (!this.active) return;
    this.view.position.copy(this.center);
    this.view.quaternion.copy(this.rotation);
    this.view.scale.copy(this.dimensions);
    this.view.material.color.setHex(this.metal ? 0x78938b : 0x735a44);
    this.view.material.metalness = this.metal ? 0.65 : 0;
  }

  private remove(): void {
    this.generation++;
    this.remaining = 0;
    this.box.remove();
    this.view.visible = false;
  }

  reset(): void {
    this.aimed = null;
    this.combo.reset();
    this.remove();
  }

  dispose(): void {
    this.reset();
    this.view.geometry.dispose();
    this.view.material.dispose();
  }
}
