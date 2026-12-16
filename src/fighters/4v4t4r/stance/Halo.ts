// The fire halo and what it feeds: big fireballs, the flamethrower and the mouth fireball.
import { Group, Vector3 } from 'three';
import { areAllies } from '../../../combat/CombatWorld';
import { blastDamage } from '../../../combat/blast';
import { chestOf } from '../../../combat/hitTests';
import type { Projectile, ProjectileKind } from '../../../combat/Projectiles';
import type { Combatant } from '../../../combat/types';
import { SOLIDS } from '../../../physics/collisionGroups';
import { createHit } from '../../../physics/PhysicsWorld';
import { energyJet, JET_CAPACITY } from '../../../vfx/energyJet';
import { EnergyParticles } from '../../../vfx/EnergyParticles';
import type { AbilityContext } from '../../types';
import { visible } from '../aiming';
import { selection } from '../ElementSelection';
import { applyBurn } from '../fire/burn';
import { ElementCurtain } from '../vfx/elementCurtain';
import type { StanceTuning } from './tuning';

/** A tapped flamethrower (s). */
const BURST = 0.3;
const up = new Vector3(0, 1, 0);
const chest = new Vector3();
const away = new Vector3();
const mouth = new Vector3();
const dir = new Vector3();
const back = new Vector3();
const tip = new Vector3();
const world = createHit();

export class Halo {
  readonly visual = new Group();
  private readonly curtain = new ElementCurtain();
  private readonly jets = new EnergyParticles(3 * JET_CAPACITY);
  private readonly big: ProjectileKind;
  private readonly breath: ProjectileKind;
  private context!: AbilityContext;
  private time = 0;
  /** Seconds until the ring is whole again. */
  private gone = 0;
  private contactIn = 0;
  private flameLeft = 0;
  private flameIn = 0;
  /** 0..1 as the ring is drawn into her mouth. */
  drawn = 0;

  constructor(private readonly tuning: StanceTuning) {
    const t = tuning;
    this.big = {
      id: '4v4t4r.fireball', radius: 0.5, gravity: 0, straightTime: 2, lifetime: 2, splat: false,
      look: 'flame', tint: 0xff6a10,
      hit: { get damage() { return t.bigDamage; }, baseKnockback: 12, knockbackGrowth: 10, launchAngle: 40 },
      onImpact: (_p, point, _n, target) => this.burst(point, t.bigBlast, t.bigBlastDamage, target),
    };
    const charged = (p: Projectile, a: number, b: number) => a + (b - a) * p.power;
    this.breath = {
      id: '4v4t4r.fireBolt', radius: 0.65, gravity: 0, straightTime: 2, lifetime: 2, splat: false,
      look: 'flame', tint: 0xff8a1a, hit: null,
      onImpact: (p, point, _n, target) => this.burst(point,
        charged(p, t.mouthBlastMin, t.mouthBlastMax), charged(p, t.mouthDamageMin, t.mouthDamageMax), null, target),
    };
    this.visual.add(this.curtain.mesh, this.jets.mesh);
  }

  get up(): boolean { return this.gone <= 1e-9; }

  /** Takes the ring; it reignites. */
  spend(): void {
    this.gone = this.tuning.haloRegrow;
    this.drawn = 0;
    this.curtain.reset();
  }

  fist(ctx: AbilityContext, from: Vector3, aim: Vector3): void {
    this.context = ctx;
    ctx.projectiles.spawn(this.big, from, dir.copy(aim).multiplyScalar(this.tuning.bigSpeed), ctx.self.id);
  }

  breathe(ctx: AbilityContext, charge: number): void {
    this.context = ctx;
    this.lips(ctx);
    dir.copy(ctx.aim.point).sub(mouth).normalize();
    const ball = ctx.projectiles.spawn(this.breath, mouth, dir.multiplyScalar(this.tuning.mouthSpeed), ctx.self.id);
    ball.power = charge;
    this.spend();
  }

  /** Held, the fire keeps coming; let go and the burst finishes. */
  flame(held: boolean): void {
    this.flameLeft = held ? Math.max(this.flameLeft, 0.05) : BURST;
  }

  stop(): void {
    this.flameLeft = this.drawn = 0;
  }

  tick(ctx: AbilityContext, on: boolean, dt: number): void {
    this.context = ctx;
    this.gone = Math.max(0, this.gone - dt);
    if (!on) {
      this.flameLeft = 0;
      return;
    }
    this.burnTouching(ctx, dt);
    this.flameIn = Math.max(0, this.flameIn - dt);
    if (this.flameLeft <= 0) return;
    this.flameLeft -= dt;
    if (this.flameIn > 1e-9) return;
    this.flameIn = this.tuning.flameInterval;
    this.scorch(ctx);
  }

  present(at: Vector3, on: boolean, dt: number): void {
    this.time += dt;
    const t = this.tuning;
    this.curtain.mesh.visible = on && this.up;
    if (this.curtain.mesh.visible) {
      this.curtain.mesh.position.copy(at);
      this.curtain.mesh.position.y += 0.75;
      this.curtain.update(dt, 1, Math.max(0.2, t.haloRadius * (1 - 0.85 * this.drawn)), 0.25, 0.55, false, 0.7);
    }
    this.jets.clear(this.time);
    if (on && this.flameLeft > 0 && this.context) {
      this.lips(this.context);
      back.copy(this.context.aim.dir).negate();
      for (let i = 0; i < 3; i++) {
        // A jet is drawn from its head backward, so the head goes at the far end.
        const length = t.flameRange * (1 - i * 0.18);
        tip.copy(mouth).addScaledVector(this.context.aim.dir, length);
        energyJet(this.jets, tip, back, length, 0.3 + i * 0.3, this.time + i * 0.37, false);
      }
    }
    this.jets.flush();
  }

  reset(): void {
    this.gone = 0;
    this.stop();
    this.curtain.reset();
    this.jets.clear(this.time);
    this.jets.flush();
  }

  dispose(): void {
    this.jets.dispose();
    this.curtain.mesh.geometry.dispose();
  }

  private lips(ctx: AbilityContext): void {
    const yaw = ctx.self.facingYaw;
    mouth.copy(ctx.self.position);
    mouth.y += ctx.self.height * 0.8;
    mouth.x -= Math.sin(yaw) * 0.5;
    mouth.z -= Math.cos(yaw) * 0.5;
  }

  /** Full damage on a direct hit, falling off to half at the rim; the one struck is not hit twice. */
  private burst(
    at: Vector3, radius: number, damage: number, spare: Combatant | null, direct?: Combatant | null,
  ): void {
    const ctx = this.context;
    for (const c of ctx.combat.all) {
      if (c.id === ctx.self.id || areAllies(ctx.self, c)) continue;
      if (c === spare) {
        applyBurn(ctx, selection(ctx).fire, c.id);
        continue;
      }
      chestOf(c, chest);
      const distance = c === direct ? 0 : Math.max(0, chest.distanceTo(at) - c.radius);
      if (distance > radius) continue;
      away.copy(chest).sub(at).setY(0);
      if (away.lengthSq() < 1e-6) away.set(0, 0, -1);
      ctx.combat.dealHit(c, {
        damage: blastDamage(distance, radius, damage, 0.5), baseKnockback: 12, knockbackGrowth: 10, launchAngle: 45,
      }, away.normalize(), ctx.self.id, '4v4t4r.fireBlast', chest);
      applyBurn(ctx, selection(ctx).fire, c.id);
    }
    ctx.events.emit('combat:explosion', { x: at.x, y: at.y, z: at.z, radius });
  }

  private burnTouching(ctx: AbilityContext, dt: number): void {
    this.contactIn -= dt;
    if (this.contactIn > 1e-9 || !this.up) return;
    this.contactIn = 0.5;
    const at = ctx.self.position;
    for (const c of ctx.combat.all) {
      if (c.id === ctx.self.id || areAllies(ctx.self, c) || Math.abs(c.position.y - at.y) > 1.5) continue;
      const gap = Math.abs(Math.hypot(c.position.x - at.x, c.position.z - at.z) - this.tuning.haloRadius);
      if (gap <= c.radius + 0.15) applyBurn(ctx, selection(ctx).fire, c.id);
    }
  }

  /** One tick of the flamethrower. */
  private scorch(ctx: AbilityContext): void {
    const t = this.tuning;
    this.lips(ctx);
    const half = (t.flameCone * Math.PI) / 180;
    for (const c of ctx.combat.all) {
      if (c.id === ctx.self.id || areAllies(ctx.self, c)) continue;
      const distance = chestOf(c, chest).distanceTo(mouth);
      if (distance - c.radius > t.flameRange) continue;
      away.copy(chest).sub(mouth).normalize();
      if (away.angleTo(ctx.aim.dir) > half + Math.atan2(c.radius, distance) || !visible(ctx, mouth, c)) continue;
      ctx.combat.damagePercent(c, t.flameDamage, ctx.self.id, '4v4t4r.flame');
      applyBurn(ctx, selection(ctx).fire, c.id);
    }
    if (ctx.physics.raycast(mouth, ctx.aim.dir, t.flameRange, SOLIDS, world) && world.collider !== null) {
      // A wall it touches goes up like any fire shot.
      up.copy(ctx.aim.dir);
      ctx.combat.damageCover(world.collider, t.flameDamage, { kind: '4v4t4r.flame', point: mouth, dir: up });
    }
  }
}
