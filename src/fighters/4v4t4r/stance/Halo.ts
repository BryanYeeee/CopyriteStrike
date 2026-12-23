// The fire halo and what it feeds: big fireballs, the flamethrower and the mouth fireball.
import { nightSource } from '../../../render/NightLights';
import { Group, Vector3 } from 'three';
import { areAllies } from '../../../combat/CombatWorld';
import { blastDamage } from '../../../combat/blast';
import { chestOf } from '../../../combat/hitTests';
import type { Projectile, ProjectileKind } from '../../../combat/Projectiles';
import type { Combatant } from '../../../combat/types';
import { SOLIDS } from '../../../physics/collisionGroups';
import { createHit } from '../../../physics/PhysicsWorld';
import { energyJet, JET_CAPACITY } from '../../../vfx/energyJet';
import { EnergyParticles, noise } from '../../../vfx/EnergyParticles';
import type { AbilityContext } from '../../types';
import { visible } from '../aiming';
import { selection } from '../ElementSelection';
import { applyBurn } from '../fire/burn';
import { ElementCurtain } from '../vfx/elementCurtain';
import type { StanceTuning } from './tuning';

/** A tapped flamethrower (s). */
const BURST = 0.3;
const up = new Vector3(0, 1, 0);
/** Height of the ring up her body: her waist. */
const WAIST = 0.62;
/** Fire explosions alive at once, and the tongues each throws out. */
const BURSTS = 4;
const TONGUES = 14;
const BURST_TIME = 0.55;
/** Streams of the ring being swallowed. */
const STREAMS = 5;
/** Flecks in the flamethrower's spray. */
const FLECKS = 950;
const X = new Vector3(1, 0, 0);
const Y = new Vector3(0, 1, 0);
const side = new Vector3();
const lift = new Vector3();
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
  private readonly jets = new EnergyParticles((3 + STREAMS + 8 + BURSTS * TONGUES) * JET_CAPACITY);
  private readonly sprayLight = nightSource(this.jets.mesh, 0xff771c, 35, 10);
  private readonly impactLight = nightSource(this.visual, 0xff982e, 88, 14);
  private readonly big: ProjectileKind;
  private readonly breath: ProjectileKind;
  private context!: AbilityContext;
  private time = 0;
  private readonly bursts = Array.from({ length: BURSTS }, () => ({ at: new Vector3(), radius: 0, age: BURST_TIME }));
  private nextBurst = 0;
  /** Seconds until the ring is whole again. */
  private gone = 0;
  private contactIn = 0;
  private flameLeft = 0;
  private flameIn = 0;
  /** 0..1 as the ring is drawn into her mouth. */
  drawn = 0;

  constructor(private readonly tuning: StanceTuning) {
    this.sprayLight.to = new Vector3();
    this.impactLight.gain = 0;
    const t = tuning;
    this.big = {
      id: '4v4t4r.fireball', fireLight: 40, radius: 0.8, gravity: 0, straightTime: 3, lifetime: 3, splat: false,
      look: 'hidden',
      hit: { get damage() { return t.bigDamage; }, baseKnockback: 12, knockbackGrowth: 10, launchAngle: 40 },
      onImpact: (_p, point, _n, target) => this.burst(point, t.bigBlast, t.bigBlastDamage, target),
    };
    const charged = (p: Projectile, a: number, b: number) => a + (b - a) * p.power;
    this.breath = {
      id: '4v4t4r.mouthFire', fireLight: 65, radius: 1, gravity: 0, straightTime: 3, lifetime: 3, splat: false,
      look: 'hidden', hit: null,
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
    ctx.projectiles.spawn(this.breath, mouth, dir.multiplyScalar(this.tuning.mouthSpeed), ctx.self.id, charge);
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
    // It reignites from nothing: wider and taller as it comes back.
    const grown = t.haloRegrow > 0 ? 1 - this.gone / t.haloRegrow : 1;
    const eased = grown * grown * (3 - 2 * grown);
    this.curtain.mesh.visible = on && eased > 0.02 && this.drawn < 0.98;
    if (this.curtain.mesh.visible) {
      this.curtain.mesh.position.copy(at);
      this.curtain.mesh.position.y += WAIST * (this.context?.self.height ?? 2);
      // It thins and fades away as she swallows it.
      const left = 1 - this.drawn;
      this.curtain.update(dt, 0.22 * left, t.haloRadius * (0.45 + 0.55 * eased), 0.25 * eased,
        0.55 * eased * (0.3 + 0.7 * left), false, (0.3 + 0.4 * eased) * (0.25 + 0.75 * left));
    }
    this.sprayLight.gain = 0;
    this.jets.clear(this.time);
    if (on && this.context) {
      if (this.drawn > 0) this.swallow(at);
      if (this.flameLeft > 0) this.spray();
    }
    this.tails();
    this.explosions(dt);
    this.jets.flush();
  }

  /** A wide, airy spray: loose flecks racing out, spreading and thinning as they go. */
  private spray(): void {
    const ctx = this.context;
    const t = this.tuning;
    this.lips(ctx);
    this.sprayLight.gain = 1;
    this.sprayLight.from.copy(mouth);
    this.sprayLight.to!.copy(mouth).addScaledVector(ctx.aim.dir, t.flameRange);
    back.copy(ctx.aim.dir);
    side.crossVectors(back, Math.abs(back.y) > 0.95 ? X : Y).normalize();
    lift.crossVectors(side, back);
    const spread = Math.tan((t.flameCone * Math.PI) / 180);
    for (let i = 0; i < FLECKS; i++) {
      const age = (noise(i) + this.time * (1.9 + noise(i + 31) * 0.8)) % 1;
      const far = age * t.flameRange;
      const angle = noise(i + 7) * Math.PI * 2 + age * 2;
      const out = Math.sqrt(noise(i + 13)) * spread * far * 0.8 + 0.08;
      tip.copy(mouth).addScaledVector(back, far)
        .addScaledVector(side, Math.cos(angle) * out).addScaledVector(lift, Math.sin(angle) * out);
      this.jets.particle(tip.x, tip.y, tip.z, 0.08 + age * 0.48 * (0.4 + noise(i + 19)), 'fire',
        0.95 - age * 0.9, Math.min(1, age * 12) * (1 - age) * 0.85, back.x, 1, back.y);
    }
  }

  /** Ribbons from the front of the ring up into her mouth, never through her head. */
  private swallow(at: Vector3): void {
    const ctx = this.context;
    this.lips(ctx);
    const yaw = ctx.self.facingYaw;
    for (let i = 0; i < STREAMS; i++) {
      const angle = yaw + (i / (STREAMS - 1) - 0.5) * 1.9;
      tip.set(at.x - Math.sin(angle) * this.tuning.haloRadius, at.y + WAIST * ctx.self.height, at.z - Math.cos(angle) * this.tuning.haloRadius);
      back.subVectors(tip, mouth);
      const whole = back.length();
      back.divideScalar(whole);
      // Each tongue runs up the line and vanishes at the lips.
      const along = (this.time * 2.2 + i * 0.23) % 1;
      tip.copy(mouth).addScaledVector(back, whole * (1 - along));
      const length = Math.min(whole * along, 1.1);
      if (length > 0.1) energyJet(this.jets, tip, back, length, 0.2 * (1 - along * 0.7), this.time + i, false);
    }
  }

  /** Long tails behind the fireballs in flight. */
  private tails(): void {
    for (const p of this.context?.projectiles.all ?? []) {
      if (!p.alive || (p.kind !== this.big && p.kind !== this.breath)) continue;
      back.copy(p.velocity).normalize().negate();
      const breath = p.kind === this.breath;
      const size = breath ? 0.8 + 0.5 * p.power : 0.7;
      const length = Math.min(breath ? 8 : 6, 0.4 + p.age * p.velocity.length());
      energyJet(this.jets, p.position, back, length, size, this.time, false);
      tip.copy(p.position).addScaledVector(back, -size * 0.6);
      energyJet(this.jets, tip, back, size * 2.2, size * 1.2, this.time + 0.5, false);
    }
  }

  private explosions(dt: number): void {
    this.impactLight.gain = 0;
    for (const blast of this.bursts) {
      if (blast.age >= BURST_TIME) continue;
      blast.age += dt;
      const k = Math.min(1, blast.age / BURST_TIME);
      if (1 - k > this.impactLight.gain) {
        this.impactLight.from.copy(blast.at).y += 0.4;
        this.impactLight.gain = 1 - k;
      }
      const reach = blast.radius * (0.3 + 0.9 * Math.sqrt(k));
      for (let i = 0; i < TONGUES; i++) {
        // Spread over a sphere by a fixed pattern.
        const y = 1 - 2 * ((i + 0.5) / TONGUES);
        const flat = Math.sqrt(1 - y * y);
        back.set(-Math.cos(i * 2.4) * flat, -y, -Math.sin(i * 2.4) * flat);
        tip.copy(blast.at).addScaledVector(back, -reach);
        energyJet(this.jets, tip, back, reach, 0.25 * blast.radius * (1 - k) + 0.05, this.time + i * 0.31, false);
      }
    }
  }

  reset(): void {
    this.impactLight.gain = 0;
    this.gone = 0;
    for (const blast of this.bursts) blast.age = BURST_TIME;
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
    const blast = this.bursts[this.nextBurst]!;
    this.nextBurst = (this.nextBurst + 1) % BURSTS;
    blast.at.copy(at);
    blast.radius = radius;
    blast.age = 0;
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
