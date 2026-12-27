// The tide ring around her, its ring waves, the ice storm and the smoke shots' projectiles.
import { publishInstances } from '../vfx/instances';
import {
  BoxGeometry, BufferAttribute, BufferGeometry, Euler, DoubleSide, Group, InstancedMesh, Matrix4, MeshBasicMaterial, MeshStandardMaterial, Quaternion, Vector3,
} from 'three';
import { areAllies } from '../../../combat/CombatWorld';
import { chestOf } from '../../../combat/hitTests';
import { PUNCH_KIND } from '../fire/PunchMove';
import type { ProjectileKind } from '../../../combat/Projectiles';
import { noise } from '../../../vfx/EnergyParticles';
import type { AbilityContext } from '../../types';
import { swell } from '../water/WaveView';
import { waterField } from '../water/WaterField';
import type { Smoke } from './Smoke';
import type { StanceTuning } from './tuning';

const WAVES = 4;
/** Pieces of swell round a ring wave, and round the ring she stands in. */
const CRESTS = 28;
const RING = 18;
const SPRAY = 4;
const SHARDS = 96;

const out = new Vector3();
const chest = new Vector3();
const dir = new Vector3();
const from = new Vector3();
const place = new Vector3();
const scale = new Vector3();
const turn = new Quaternion();
const matrix = new Matrix4();
const UP = new Vector3(0, 1, 0);
const FORWARD = new Vector3(0, 0, 1);

/** A long jagged point along +Z with splinters breaking off behind it, one unit long. */
function shardGeometry(): BufferGeometry {
  const positions: number[] = [];
  /** A crooked spike: an uneven ring between a tip and a tail. */
  const spike = (x: number, y: number, z: number, wide: number, long: number, yaw: number, pitch: number): void => {
    const lean = new Euler(pitch, yaw, 0);
    const point = (a: number, b: number, c: number) => new Vector3(a, b, c).applyEuler(lean).add(new Vector3(x, y, z));
    const ring = [[0.5, 0], [0.1, 0.32], [-0.38, 0.12], [-0.18, -0.45], [0.26, -0.2]]
      .map(([a, b]) => point(a! * wide, b! * wide, -long * 0.12));
    const tip = point(0, 0, long * 0.62);
    const tail = point(0, 0, -long * 0.38);
    ring.forEach((at, i) => {
      const next = ring[(i + 1) % ring.length]!;
      for (const v of [at, next, tip, next, at, tail]) positions.push(v.x, v.y, v.z);
    });
  };
  spike(0, 0, 0, 1, 1, 0, 0);
  spike(0.3, 0.12, -0.14, 0.45, 0.55, 0.5, -0.25);
  spike(-0.28, -0.08, -0.2, 0.4, 0.5, -0.55, 0.15);
  spike(0.04, -0.3, -0.26, 0.35, 0.4, 0.1, 0.6);
  const geometry = new BufferGeometry();
  geometry.setAttribute('position', new BufferAttribute(new Float32Array(positions), 3));
  geometry.computeVertexNormals();
  return geometry;
}

export class Tide {
  readonly visual = new Group();
  private readonly water = new InstancedMesh(swell(), new MeshStandardMaterial({
    vertexColors: true, emissive: 0x0a2f66, transparent: true, opacity: 0.82, flatShading: true,
    roughness: 0.3, side: DoubleSide,
  }), RING + WAVES * CRESTS);
  private readonly foam = new InstancedMesh(new BoxGeometry(1, 1, 1),
    new MeshBasicMaterial({ color: 0xdffaff }), (RING + WAVES * CRESTS) * SPRAY);
  /** Sharp cones, point first. */
  private readonly ice = new InstancedMesh(shardGeometry(),
    new MeshStandardMaterial({ color: 0xe4faff, emissive: 0x4fb6e8, flatShading: true, roughness: 0.2 }), SHARDS);
  private projectiles: AbilityContext['projectiles'] | null = null;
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
    for (const mesh of [this.water, this.foam, this.ice]) {
      mesh.frustumCulled = false;
      mesh.count = 0;
      mesh.userData.skipSoulMask = true;
      this.visual.add(mesh);
    }
    const t = tuning;
    this.shard = {
      id: '4v4t4r.shard', radius: 0.15, gravity: 0, splat: false, look: 'hidden',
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
      const reach = Math.max(1, dir.length());
      dir.normalize();
      from.copy(ctx.self.position).addScaledVector(dir.applyAxisAngle(UP, (share - 0.5) * cone), t.tideRadius * 0.4);
      from.y += 0.9;
      // Lifted or dipped with the aim, spread by a fixed pattern.
      const rise = (ctx.aim.point.y - from.y) / reach;
      // Level, not into the floor, when aiming at the ground from standing on it.
      dir.y = (ctx.motor.snapshot.grounded ? Math.max(0, rise) : rise) + (i % 3) * 0.015;
      const lead = 1 - 0.7 * Math.abs(share - 0.5);
      ctx.projectiles.spawn(this.shard, from, dir.normalize().multiplyScalar(t.shardSpeed * lead), ctx.self.id);
    }
    return true;
  }

  get stormShare(): number {
    return this.tuning.shardCooldown > 0 ? this.stormIn / this.tuning.shardCooldown : 0;
  }

  /** `ringOn`: the Water stance is up. Waves already out finish either way. */
  tick(ctx: AbilityContext, ringOn: boolean, dt: number): void {
    const t = this.tuning;
    this.projectiles = ctx.projectiles;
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
    this.water.count = this.foam.count = this.ice.count = 0;
    if (ringOn) this.crests(at, t.tideRadius, 0.7, RING, this.time * 1.8);
    for (const wave of this.waves) {
      if (wave.age === null) continue;
      const share = Math.min(1, wave.age / t.ringWaveTime);
      this.crests(wave.center, t.ringWaveRadius * share, 1.6 * (1 - share * share) + 0.1, CRESTS, 0);
    }
    for (const p of this.projectiles?.all ?? []) {
      if (!p.alive || p.kind !== this.shard || this.ice.count >= SHARDS) continue;
      dir.copy(p.velocity).normalize();
      this.ice.setMatrixAt(this.ice.count++,
        matrix.compose(p.position, turn.setFromUnitVectors(FORWARD, dir), scale.set(0.34, 0.34, 1.4)));
    }
    for (const mesh of [this.water, this.foam, this.ice]) publishInstances(mesh);
  }

  /** A circle of the waves' own swell, curling outward, with spray off the lip. */
  private crests(center: Vector3, radius: number, height: number, count: number, spun: number): void {
    const width = (Math.PI * 2 * radius) / count * 1.15;
    for (let i = 0; i < count; i++) {
      const angle = (i / count) * Math.PI * 2 + spun;
      const tall = height * (0.85 + 0.25 * Math.sin(this.time * 9 + i * 1.7));
      place.set(Math.cos(angle) * radius, 0, Math.sin(angle) * radius).add(center);
      // The swell's lip is at -Z.
      turn.setFromAxisAngle(UP, -angle - Math.PI / 2);
      this.water.setMatrixAt(this.water.count++, matrix.compose(place, turn, scale.set(width, tall, tall * 0.9 + 0.2)));
      for (let j = 0; j < SPRAY; j++) {
        const loose = (this.time * 2 + noise(i * 5 + j)) % 1;
        const along = angle + ((j + 0.5) / SPRAY - 0.5) * (Math.PI * 2 / count);
        const out = radius + tall * 0.45 + loose * 0.3;
        place.set(Math.cos(along) * out, tall * (1 + 0.5 * Math.sin(loose * Math.PI)), Math.sin(along) * out).add(center);
        this.foam.setMatrixAt(this.foam.count++,
          matrix.compose(place, turn, scale.setScalar(0.04 + 0.1 * tall * (1 - loose))));
      }
    }
  }

  reset(): void {
    for (const wave of this.waves) wave.age = null;
    this.water.count = this.foam.count = this.ice.count = 0;
  }

  dispose(): void {
    for (const mesh of [this.water, this.foam, this.ice]) {
      mesh.dispose();
      mesh.geometry.dispose();
      (mesh.material as MeshBasicMaterial).dispose();
    }
  }
}
