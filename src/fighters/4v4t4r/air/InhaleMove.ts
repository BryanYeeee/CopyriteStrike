import { Vector3 } from 'three';
import { areAllies } from '../../../combat/CombatWorld';
import type { ProjectileKind } from '../../../combat/Projectiles';
import { chestOf } from '../../../combat/hitTests';
import type { HitSpec } from '../../../combat/types';
import type { ButtonState } from '../../../input/actions';
import { yawFromDirection } from '../../../movement/states/common';
import type { AbilityContext, AbilityStatus, PresentContext } from '../../types';
import { visible } from '../aiming';
import type { ElementMove } from '../elementMove';
import { ELEMENT_TINT, selection } from '../ElementSelection';
import { AVATAR_ICONS } from '../icons';
import type { GesturePhase } from '../PressGesture';
import type { AirTuning } from './tuning';
import { BOX_KIND, WindboxView } from './WindboxView';

const mouth = new Vector3();
const dir = new Vector3();
const chest = new Vector3();
const DEG = Math.PI / 180;

/** Air's RMB: tap a small windbox; hold to draw breath (and enemies) in, then let go. */
export class InhaleMove implements ElementMove {
  private readonly shown: AbilityStatus = {
    label: 'Inhale', cooldown: 0, active: false, icon: AVATAR_ICONS.air, tint: ELEMENT_TINT.air,
  };
  private readonly view = new WindboxView();
  readonly visual = this.view.root;
  /** Seconds of drawing breath, or null. */
  private breath: number | null = null;
  /** One kind per box in the air, so each keeps its own size. */
  private readonly boxes: { kind: ProjectileKind; charge: number }[];
  private next = 0;

  constructor(private readonly context: AbilityContext, private readonly tuning: AirTuning) {
    const t = tuning;
    const mix = (a: number, b: number, c: number) => a + (b - a) * c;
    this.boxes = Array.from({ length: 6 }, () => {
      const box = { charge: 0 } as { kind: ProjectileKind; charge: number };
      const hit: HitSpec = {
        get damage() { return mix(t.boxDamageMin, t.boxDamageMax, box.charge); },
        baseKnockback: 0,
        knockbackGrowth: 0,
        get launchAngle() { return t.boxAngle; },
        get fixedLaunch() { return mix(t.boxLaunchMin, t.boxLaunchMax, box.charge); },
      };
      box.kind = {
        id: BOX_KIND,
        get radius() { return mix(t.boxSizeMin, t.boxSizeMax, box.charge) / 2; },
        straightTime: 10,
        gravity: 0,
        get lifetime() { return t.boxLife; },
        hit,
        splat: false,
        look: 'hidden',
        onImpact: (p) => this.view.burst(p.position, p.kind.radius * 2),
      };
      return box;
    });
  }

  /** 0..1, or null when she isn't inhaling. */
  get charge(): number | null {
    return this.breath === null ? null : Math.min(1, this.breath / this.tuning.inhaleCharge);
  }

  update(ctx: AbilityContext, phase: GesturePhase, button: Readonly<ButtonState>, dt: number): void {
    if (this.breath === null) {
      if (!ctx.gate.allows('secondary') || !ctx.gate.allows('inhale')) return;
      if (phase === 'tap') this.fire(ctx, 0);
      if (phase !== 'holdStart') return;
      this.breath = 0;
      this.shown.active = true;
      ctx.gate.begin('inhale', () => this.cancel(ctx));
      ctx.events.emit('ability:used', { ability: '4v4t4r.secondary', variant: 'inhale' });
      return;
    }
    if (!button.held) {
      const charge = this.charge!;
      this.cancel(ctx);
      this.fire(ctx, charge);
      return;
    }
    this.breath += dt;
    this.shown.progress = this.charge!;
    selection(ctx).slow(this.tuning.inhaleMove);
    ctx.motor.face(yawFromDirection(ctx.aim.dir.x, ctx.aim.dir.z));
    this.draw(ctx);
  }

  cancel(ctx: AbilityContext): void {
    if (this.breath === null) return;
    this.breath = null;
    this.shown.active = false;
    this.shown.progress = undefined;
    ctx.gate.end('inhale');
    ctx.events.emit('ability:used', { ability: '4v4t4r.secondary', variant: 'inhaleEnd' });
  }

  reset(): void {
    this.breath = null;
    this.shown.active = false;
    this.shown.progress = undefined;
    this.view.reset();
  }

  present(_ctx: PresentContext, frameDt: number): void {
    const { self, projectiles } = this.context;
    this.view.update(projectiles, self, this.charge, this.tuning, frameDt);
  }

  status(): Readonly<AbilityStatus> { return this.shown; }

  private lips(ctx: AbilityContext): Vector3 {
    const yaw = ctx.self.facingYaw;
    mouth.copy(ctx.self.position);
    mouth.y += ctx.self.height * 0.85;
    mouth.x -= Math.sin(yaw) * 0.4;
    mouth.z -= Math.cos(yaw) * 0.4;
    return mouth;
  }

  /** Enemies in the cone come toward her mouth. */
  private draw(ctx: AbilityContext): void {
    const t = this.tuning;
    this.lips(ctx);
    const cone = Math.cos((t.inhaleCone / 2) * DEG);
    for (const c of ctx.combat.all) {
      if (c.id === ctx.self.id || areAllies(ctx.self, c)) continue;
      const distance = chestOf(c, chest).distanceTo(mouth);
      if (distance > t.inhaleReach || distance < 1.5) continue;
      dir.copy(chest).sub(mouth).divideScalar(distance);
      if (dir.dot(ctx.aim.dir) < cone || !visible(ctx, mouth, c)) continue;
      dir.copy(mouth).sub(chest).setY(0).normalize();
      if (c.velocity.dot(dir) >= t.inhalePull - 0.5) continue;
      ctx.combat.push(c, dir, t.inhalePull);
    }
  }

  private fire(ctx: AbilityContext, charge: number): void {
    const box = this.boxes[this.next]!;
    this.next = (this.next + 1) % this.boxes.length;
    box.charge = charge;
    const yaw = yawFromDirection(ctx.aim.dir.x, ctx.aim.dir.z);
    ctx.motor.face(yaw);
    this.lips(ctx);
    dir.copy(ctx.aim.point).sub(mouth);
    if (dir.dot(ctx.aim.dir) <= 0) dir.copy(ctx.aim.dir);
    dir.normalize();
    ctx.projectiles.spawn(box.kind, mouth, dir.multiplyScalar(this.tuning.boxSpeed), ctx.self.id);
    ctx.events.emit('ability:used', { ability: '4v4t4r.secondary', variant: 'windbox' });
  }
}
