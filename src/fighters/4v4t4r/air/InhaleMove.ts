import { STANCE_ID, type StanceAbility } from '../stance/StanceAbility';
import { Vector3 } from 'three';
import { areAllies } from '../../../combat/CombatWorld';
import { chestOf } from '../../../combat/hitTests';
import type { HitSpec } from '../../../combat/types';
import type { ButtonState } from '../../../input/actions';
import { yawFromDirection } from '../../../movement/states/common';
import type { AbilityContext, AbilityStatus, PresentContext } from '../../types';
import { visible } from '../aiming';
import type { ElementMove } from '../elementMove';
import { ELEMENT_TINT, selection } from '../ElementSelection';
import { AVATAR_ICONS } from '../icons';
import type { GesturePhase } from '../../PressGesture';
import type { AirTuning } from './tuning';
import { SteamView } from './SteamView';

const mouth = new Vector3();
const dir = new Vector3();
const chest = new Vector3();
const DEG = Math.PI / 180;

/** How long she is blowing (s). */
const BLOW_TIME = 0.4;
const out = new Vector3();

/** A blast of breath still travelling out. */
interface Gust {
  readonly from: Vector3;
  readonly dir: Vector3;
  readonly struck: Set<string>;
  charge: number;
  /** How far its front has got, or null when spent. */
  front: number | null;
}

/** Air's RMB: tap a small puff; hold to draw breath (and enemies) in, then let go. */
export class InhaleMove implements ElementMove {
  private readonly shown: AbilityStatus = {
    label: 'Inhale', cooldown: 0, active: false, icon: AVATAR_ICONS.air, tint: ELEMENT_TINT.air,
  };
  private readonly view = new SteamView();
  readonly visual = this.view.root;
  /** Seconds of drawing breath, or null. */
  private breath: number | null = null;
  private readonly gusts: Gust[] = Array.from({ length: 4 }, () => ({
    from: new Vector3(), dir: new Vector3(), struck: new Set<string>(), charge: 0, front: null,
  }));
  private next = 0;

  constructor(private readonly context: AbilityContext, private readonly tuning: AirTuning) {}

  tick(ctx: AbilityContext, dt: number): void {
    for (const gust of this.gusts) if (gust.front !== null) this.advance(ctx, gust, dt);
  }

  /** 0..1, or null when she isn't inhaling. */
  get charge(): number | null {
    return this.breath === null ? null : Math.min(1, this.breath / this.tuning.inhaleCharge);
  }

  update(ctx: AbilityContext, phase: GesturePhase, button: Readonly<ButtonState>, dt: number): void {
    const halo = selection(ctx).stance === 'fire' ? ctx.module<StanceAbility>(STANCE_ID)!.halo : null;
    this.shown.label = halo ? 'Swallow Fire' : 'Inhale';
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
    if (halo) halo.drawn = this.charge!;
    else this.draw(ctx);
  }

  cancel(ctx: AbilityContext): void {
    if (this.breath === null) return;
    this.breath = null;
    const halo = ctx.module<StanceAbility>(STANCE_ID)?.halo;
    if (halo) halo.drawn = 0;
    this.shown.active = false;
    this.shown.progress = undefined;
    ctx.gate.end('inhale');
    ctx.events.emit('ability:used', { ability: '4v4t4r.secondary', variant: 'inhaleEnd' });
  }

  reset(): void {
    this.breath = null;
    this.shown.active = false;
    this.shown.progress = undefined;
    for (const gust of this.gusts) gust.front = null;
    this.view.reset();
  }

  present(_ctx: PresentContext, frameDt: number): void {
    this.view.update(this.context.self, this.charge, this.tuning, frameDt);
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
    const t = this.tuning;
    if (selection(ctx).stance === 'fire') {
      ctx.motor.face(yawFromDirection(ctx.aim.dir.x, ctx.aim.dir.z));
      ctx.module<StanceAbility>(STANCE_ID)!.halo.breathe(ctx, charge);
      ctx.events.emit('ability:used', { ability: '4v4t4r.secondary', variant: 'steam', duration: BLOW_TIME });
      return;
    }
    const gust = this.gusts[this.next]!;
    this.next = (this.next + 1) % this.gusts.length;
    ctx.motor.face(yawFromDirection(ctx.aim.dir.x, ctx.aim.dir.z));
    gust.from.copy(this.lips(ctx));
    gust.dir.copy(ctx.aim.point).sub(mouth);
    if (gust.dir.dot(ctx.aim.dir) <= 0) gust.dir.copy(ctx.aim.dir);
    gust.dir.normalize();
    gust.charge = charge;
    gust.front = 0;
    gust.struck.clear();
    this.recoil(ctx, gust.dir, charge);
    this.view.blow(gust.from, gust.dir, this.reach(charge), (t.gustCone / 2) * DEG, charge);
    ctx.events.emit('ability:used', { ability: '4v4t4r.secondary', variant: 'steam', duration: BLOW_TIME });
  }

  /** The breath throws her back as hard as it throws whoever it hits. */
  private recoil(ctx: AbilityContext, dir: Vector3, charge: number): void {
    const t = this.tuning;
    const speed = (t.gustLaunchMin + (t.gustLaunchMax - t.gustLaunchMin) * charge) * t.gustRecoil;
    if (speed <= 0) return;
    const snap = ctx.motor.snapshot;
    out.copy(dir).multiplyScalar(-speed);
    // A fall is stopped before the kick; on the ground, a small hop lets her slide back.
    out.y += Math.max(0, -snap.velocity.y);
    if (snap.grounded) out.y = Math.max(out.y, 4);
    ctx.motor.addVelocity(out);
    ctx.motor.requestState('air', { powered: true });
  }

  private reach(charge: number): number {
    const t = this.tuning;
    return t.gustRangeMin + (t.gustRangeMax - t.gustRangeMin) * charge;
  }

  /** The front rolls out, striking each enemy it reaches once. */
  private advance(ctx: AbilityContext, gust: Gust, dt: number): void {
    const t = this.tuning;
    const reach = this.reach(gust.charge);
    const front = Math.min(reach, gust.front! + t.gustSpeed * dt);
    gust.front = front >= reach ? null : front;
    const half = (t.gustCone / 2) * DEG;
    const mix = (a: number, b: number) => a + (b - a) * gust.charge;
    for (const c of ctx.combat.all) {
      if (c.id === ctx.self.id || areAllies(ctx.self, c) || gust.struck.has(c.id)) continue;
      const distance = chestOf(c, chest).distanceTo(gust.from);
      if (distance - c.radius > front) continue;
      out.copy(chest).sub(gust.from).divideScalar(Math.max(distance, 1e-5));
      // The body has width: it counts if any of it is inside the cone.
      if (out.angleTo(gust.dir) > half + Math.atan2(c.radius, distance) || !visible(ctx, gust.from, c)) continue;
      gust.struck.add(c.id);
      const hit: HitSpec = {
        damage: mix(t.gustDamageMin, t.gustDamageMax), baseKnockback: 0, knockbackGrowth: 0,
        launchAngle: t.gustAngle, fixedLaunch: mix(t.gustLaunchMin, t.gustLaunchMax),
      };
      ctx.combat.dealHit(c, hit, gust.dir, ctx.self.id, '4v4t4r.steam', chest);
    }
  }
}
