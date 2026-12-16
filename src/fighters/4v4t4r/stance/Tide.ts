// The tide ring around her, its ring waves, the ice storm and the smoke shots' projectiles.
import { BoxGeometry, Group, InstancedMesh, Matrix4, MeshBasicMaterial, Quaternion, Euler, Vector3 } from 'three';
import { areAllies } from '../../../combat/CombatWorld';
import { chestOf } from '../../../combat/hitTests';
import { PUNCH_KIND } from '../fire/PunchMove';
import type { ProjectileKind } from '../../../combat/Projectiles';
import { noise } from '../../../vfx/EnergyParticles';
import type { AbilityContext } from '../../types';
import { waterField } from '../water/WaterField';
import type { Smoke } from './Smoke';
import type { StanceTuning } from './tuning';

const WAVES = 4;
const BLOCKS = 64;
const RING = 40;

const out = new Vector3();
const chest = new Vector3();
const dir = new Vector3();
const from = new Vector3();
const place = new Vector3();
const scale = new Vector3();
const turn = new Quaternion();
const spin = new Euler();
const matrix = new Matrix4();
const UP = new Vector3(0, 1, 0);

export class Tide {
  readonly visual = new Group();
  private readonly water = new InstancedMesh(new BoxGeometry(1, 1, 1),
    new MeshBasicMaterial({ color: 0x3fb4ff, transparent: true, opacity: 0.75, depthWrite: false }),
    RING + WAVES * BLOCKS);
  private readonly waves = Array.from({ length: WAVES }, () => ({
    center: new Vector3(), age: null as number | null, struck: new Set<string>(),
  }));
  private readonly shard: ProjectileKind;
  readonly smokeShot: ProjectileKind;
  private next = 0;
  private tickIn = 0;
  private stormIn = 0;
  private waveIn = 0;
  private time = 0;

  constructor(private readonly tuning: StanceTuning, private readonly smoke: Smoke) {
    this.water.frustumCulled = false;
    this.water.count = 0;
    this.water.userData.skipSoulMask = true;
    this.visual.add(this.water);
    const t = tuning;
    this.shard = {
      id: '4v4t4r.shard', radius: 0.15, gravity: 0, splat: false, look: 'water', tint: 0xcdefff,
      get straightTime() { return t.shardLife; },
      get lifetime() { return t.shardLife; },
      hit: { get damage() { return t.shardDamage; }, baseKnockback: 4, knockbackGrowth: 0, launchAngle: 20 },
    };
    this.smokeShot = {
      id: '4v4t4r.smokePunch', radius: 0.3, gravity: 0, splat: false, look: 'burst', tint: 0x77777f,
      straightTime: 0.6, lifetime: 0.6,
      hit: { get damage() { return t.smokePunchDamage; }, baseKnockback: 2, knockbackGrowth: 0, launchAngle: 10 },
      onImpact: (_p, point) => this.smoke.add(point),
      onExpire: (p) => this.smoke.add(p.position),
    };
  }

  /** A ring wave, unless the last one is too recent. */
  cast(ctx: AbilityContext): boolean {
    if (this.waveIn > 1e-9) return false;
    this.waveIn = this.tuning.ringWaveInterval;
    const wave = this.waves[this.next]!;
    this.next = (this.next + 1) % WAVES;
    wave.center.copy(ctx.self.position);
    wave.age = 0;
    wave.struck.clear();
    return true;
  }

  /** Shards from the front of the ring. */
  storm(ctx: AbilityContext): boolean {
    const t = this.tuning;
    if (this.stormIn > 1e-9) return false;
    this.stormIn = t.shardCooldown;
    const count = Math.round(t.shardCount);
    const cone = (t.shardCone * Math.PI) / 180;
    for (let i = 0; i < count; i++) {
      const share = count === 1 ? 0.5 : i / (count - 1);
      dir.copy(ctx.aim.point).sub(ctx.self.position).setY(0);
      if (dir.lengthSq() < 1e-6) dir.copy(ctx.aim.dir).setY(0);
      dir.normalize();
      from.copy(ctx.self.position).addScaledVector(dir.applyAxisAngle(UP, (share - 0.5) * cone), t.tideRadius * 0.4);
      from.y += 0.9;
      // Lifted or dipped with the aim, spread by a fixed pattern.
      dir.y = ctx.aim.dir.y + ((i % 3) - 1) * 0.02;
      ctx.projectiles.spawn(this.shard, from, dir.normalize().multiplyScalar(t.shardSpeed), ctx.self.id);
    }
    return true;
  }

  get stormShare(): number {
    return this.tuning.shardCooldown > 0 ? this.stormIn / this.tuning.shardCooldown : 0;
  }

  /** `ringOn`: the Water stance is up. Waves already out finish either way. */
  tick(ctx: AbilityContext, ringOn: boolean, dt: number): void {
    const t = this.tuning;
    this.waveIn = Math.max(0, this.waveIn - dt);
    this.stormIn = Math.max(0, this.stormIn - dt);
    for (const wave of this.waves) {
      if (wave.age === null) continue;
      wave.age += dt;
      const radius = t.ringWaveRadius * Math.min(1, wave.age / t.ringWaveTime);
      const { waveSlow, waveSlowTime } = waterField(ctx).tuning;
      for (const c of ctx.combat.all) {
        if (c.id === ctx.self.id || areAllies(ctx.self, c) || wave.struck.has(c.id)) continue;
        out.set(c.position.x - wave.center.x, 0, c.position.z - wave.center.z);
        if (out.length() - c.radius > radius || Math.abs(c.position.y - wave.center.y) > 1.5) continue;
        wave.struck.add(c.id);
        if (out.lengthSq() < 1e-6) out.set(0, 0, -1);
        ctx.combat.dealHit(c, {
          damage: t.ringWaveDamage, baseKnockback: t.ringWavePush, knockbackGrowth: 0, launchAngle: 20,
        }, out.normalize(), ctx.self.id, '4v4t4r.ringWave', chestOf(c, chest));
        ctx.combat.applyEffect(c.id, ctx.self.id, { kind: 'slow', magnitude: waveSlow, duration: waveSlowTime });
      }
      if (wave.age >= t.ringWaveTime - 1e-9) wave.age = null;
    }
    if (ringOn) this.douse(ctx);
    if (!ringOn) {
      this.tickIn = 0;
      return;
    }
    this.tickIn -= dt;
    if (this.tickIn > 1e-9) return;
    this.tickIn = t.tideInterval;
    const at = ctx.self.position;
    for (const c of ctx.combat.all) {
      if (c.id === ctx.self.id || areAllies(ctx.self, c)) continue;
      if (Math.hypot(c.position.x - at.x, c.position.z - at.z) - c.radius > t.tideRadius) continue;
      if (Math.abs(c.position.y - at.y) > 2) continue;
      ctx.combat.damagePercent(c, t.tideDamage, ctx.self.id, '4v4t4r.tide');
      ctx.combat.applyEffect(c.id, ctx.self.id, { kind: 'slow', magnitude: t.tideSlow, duration: 0.5 });
    }
  }

  /** Her fire punches turn to smoke as they cross the ring. */
  private douse(ctx: AbilityContext): void {
    const at = ctx.self.position;
    for (const p of ctx.projectiles.all) {
      if (!p.alive || p.kind.id !== PUNCH_KIND || p.ownerId !== ctx.self.id) continue;
      if (Math.hypot(p.position.x - at.x, p.position.z - at.z) < this.tuning.tideRadius) continue;
      p.kind = this.smokeShot;
      p.age = 0;
    }
  }

  present(at: Vector3, ringOn: boolean, dt: number): void {
    const t = this.tuning;
    this.time += dt;
    this.water.count = 0;
    if (ringOn) {
      for (let i = 0; i < RING; i++) {
        const angle = (i / RING) * Math.PI * 2 + this.time * 2.5;
        place.set(Math.cos(angle) * t.tideRadius, 0.5 + 0.18 * Math.sin(angle * 3 + this.time * 6),
          Math.sin(angle) * t.tideRadius).add(at);
        this.water.setMatrixAt(this.water.count++, matrix.compose(place,
          turn.setFromEuler(spin.set(0, -angle, 0)), scale.set(0.16, 0.12 + 0.12 * noise(i), 0.6)));
      }
    }
    for (const wave of this.waves) {
      if (wave.age === null) continue;
      const share = Math.min(1, wave.age / t.ringWaveTime);
      const radius = t.ringWaveRadius * share;
      const step = (Math.PI * 2 * radius) / BLOCKS;
      for (let i = 0; i < BLOCKS; i++) {
        const angle = (i / BLOCKS) * Math.PI * 2;
        const height = 1.1 * (1 - share * share) * (0.7 + 0.5 * noise(i));
        place.set(Math.cos(angle) * radius, height / 2, Math.sin(angle) * radius).add(wave.center);
        this.water.setMatrixAt(this.water.count++, matrix.compose(place,
          turn.setFromEuler(spin.set(0, -angle, 0)), scale.set(0.45, height + 0.05, step * 1.1)));
      }
    }
    this.water.instanceMatrix.needsUpdate = true;
  }

  reset(): void {
    for (const wave of this.waves) wave.age = null;
    this.water.count = 0;
  }

  dispose(): void {
    this.water.geometry.dispose();
    this.water.material.dispose();
  }
}
