// Everything of hers that is water on the ground: hits, the frost front, thaw and ice underfoot.
import { Group, Vector3 } from 'three';
import type { Projectile, ProjectileKind } from '../../../combat/Projectiles';
import { areAllies } from '../../../combat/CombatWorld';
import { chestOf } from '../../../combat/hitTests';
import type { Combatant, HitSpec } from '../../../combat/types';
import type { AbilityContext, AbilityModule, PresentContext } from '../../types';
import { selection } from '../ElementSelection';
import { waterSection, type WaterTuning } from './tuning';
import { Waves, type Wave } from './Waves';
import { SplashView } from './SplashView';
import { WaveView } from './WaveView';

export const FIELD_ID = '4v4t4r.field';
/** How close to the lip still counts as leaving off the end (m). */
const LIP_MARGIN = 0.7;

const chest = new Vector3();
const away = new Vector3();
const velocity = new Vector3();
export const BALL_KIND = '4v4t4r.waterBall';

export class WaterField implements AbilityModule {
  readonly id = FIELD_ID;
  private readonly view = new WaveView();
  private readonly splashes = new SplashView();
  readonly visual = new Group().add(this.view.root, this.splashes.root);
  private ball!: ProjectileKind;
  private splashHit!: HitSpec;
  tuning!: WaterTuning;
  waves!: Waves;
  private context!: AbilityContext;
  private hit!: HitSpec;
  /** The ice she stood on last tick. */
  private underfoot: Wave | null = null;
  private jumped = false;
  private off: () => void = () => {};

  init(ctx: AbilityContext): void {
    this.context = ctx;
    this.tuning = ctx.tuning.register(waterSection, { owner: ctx.def.id });
    this.waves = new Waves(ctx.physics, this.tuning);
    const t = this.tuning;
    this.hit = {
      get damage() { return t.waveDamage; },
      baseKnockback: 0,
      knockbackGrowth: 0,
      get launchAngle() { return t.waveAngle; },
      get fixedLaunch() { return t.wavePush; },
    };
    this.splashHit = {
      get damage() { return t.splashDamage; },
      baseKnockback: 0,
      knockbackGrowth: 0,
      get launchAngle() { return t.splashAngle; },
      get fixedLaunch() { return t.splashPush; },
    };
    const burst = (p: Projectile): void => this.splash(ctx, p.position);
    this.ball = {
      id: BALL_KIND,
      get radius() { return t.ballRadius; },
      straightTime: 0,
      get gravity() { return t.ballGravity; },
      lifetime: 3,
      hit: null,
      splat: false,
      look: 'water',
      tint: 0x2f8be0,
      onImpact: burst,
      onExpire: burst,
    };
    this.off = ctx.events.on('movement:jumped', () => { this.jumped = true; });
  }

  fixedUpdate(ctx: AbilityContext, _button: unknown, dt: number): void {
    this.waves.tick(dt);
    this.spreadFrost(ctx, dt);
    this.strike(ctx);
    this.skate(ctx);
  }

  /** Throws a water ball. */
  lob(ctx: AbilityContext, from: Vector3, dir: Vector3): void {
    ctx.projectiles.spawn(this.ball, from, velocity.copy(dir).multiplyScalar(this.tuning.ballSpeed), ctx.self.id);
  }

  private splash(ctx: AbilityContext, at: Vector3): void {
    const t = this.tuning;
    this.splashes.burst(at, t.splashRadius);
    for (const c of ctx.combat.all) {
      if (c.id === ctx.self.id || areAllies(ctx.self, c)) continue;
      chestOf(c, chest);
      if (chest.distanceTo(at) > t.splashRadius + c.radius) continue;
      away.copy(chest).sub(at).setY(0);
      if (away.lengthSq() < 1e-6) away.set(0, 0, -1);
      ctx.combat.dealHit(c, this.splashHit, away.normalize(), ctx.self.id, '4v4t4r.splash', chest);
      ctx.combat.applyEffect(c.id, ctx.self.id, { kind: 'slow', magnitude: t.waveSlow, duration: t.waveSlowTime });
    }
  }

  /** Starts the frost running to every wave that is still water. False if there is none. */
  freeze(ctx: AbilityContext): boolean {
    let any = false;
    for (const wave of this.waves.all) {
      if (wave.state !== 'moving' && wave.state !== 'standing') continue;
      wave.freezeIn = wave.position.distanceTo(ctx.self.position) / this.tuning.freezeSpread;
      any = true;
    }
    return any;
  }

  /** All her ice back to standing water. False if there is none. */
  thaw(): boolean {
    let any = false;
    for (let i = 0; i < this.waves.all.length; i++) {
      if (this.waves.all[i]!.state !== 'ice') continue;
      this.waves.thaw(i);
      any = true;
    }
    return any;
  }

  present(_ctx: PresentContext, frameDt: number): void {
    this.view.update(this.waves, this.tuning, frameDt);
    this.splashes.update(frameDt);
  }

  reset(): void {
    this.waves.clear();
    this.splashes.reset();
    this.underfoot = null;
    this.jumped = false;
    selection(this.context).grip = 1;
  }

  dispose(): void {
    this.off();
    this.waves.clear();
    this.view.dispose();
    this.splashes.dispose();
  }

  private spreadFrost(ctx: AbilityContext, dt: number): void {
    for (let i = 0; i < this.waves.all.length; i++) {
      const wave = this.waves.all[i]!;
      if (wave.freezeIn === null) continue;
      wave.freezeIn -= dt;
      if (wave.freezeIn > 0) continue;
      if (wave.state !== 'moving' && wave.state !== 'standing') wave.freezeIn = null;
      else if (this.waves.freeze(i)) this.encase(ctx, wave);
    }
  }

  private encase(ctx: AbilityContext, wave: Wave): void {
    const t = this.tuning;
    for (const c of ctx.combat.all) {
      if (c.id === ctx.self.id || areAllies(ctx.self, c) || !this.touches(wave, c)) continue;
      ctx.combat.applyEffect(c.id, ctx.self.id, { kind: 'root', magnitude: 1, duration: t.encaseRoot });
      ctx.combat.damagePercent(c, t.encaseDamage, ctx.self.id, '4v4t4r.encase');
    }
  }

  private strike(ctx: AbilityContext): void {
    const t = this.tuning;
    for (const wave of this.waves.all) {
      if (wave.state !== 'moving' && wave.state !== 'standing') continue;
      for (const c of ctx.combat.all) {
        if (c.id === ctx.self.id || areAllies(ctx.self, c) || wave.struck.has(c.id)) continue;
        if (!this.touches(wave, c)) continue;
        wave.struck.add(c.id);
        ctx.combat.dealHit(c, this.hit, wave.dir, ctx.self.id, '4v4t4r.wave', chestOf(c, chest));
        ctx.combat.applyEffect(c.id, ctx.self.id, { kind: 'slow', magnitude: t.waveSlow, duration: t.waveSlowTime });
      }
    }
  }

  /** The capsule against the wave's box, in the wave's own frame. */
  private touches(wave: Wave, c: Combatant): boolean {
    const t = this.tuning;
    const dx = c.position.x - wave.position.x;
    const dz = c.position.z - wave.position.z;
    const along = dx * wave.dir.x + dz * wave.dir.z;
    const across = dz * wave.dir.x - dx * wave.dir.z;
    return Math.abs(along) <= t.waveLength * wave.size / 2 + c.radius
      && Math.abs(across) <= t.waveWidth * wave.size / 2 + c.radius
      && c.position.y <= wave.position.y + t.waveLip * wave.size && c.position.y + c.height >= wave.position.y;
  }

  /** Low friction on ice, and the throw off its lip. */
  private skate(ctx: AbilityContext): void {
    const t = this.tuning;
    const snap = ctx.motor.snapshot;
    const on = snap.grounded ? this.waves.iceAt(snap.groundCollider) : null;
    selection(ctx).grip = on ? t.iceFriction : 1;
    const left = this.underfoot;
    this.underfoot = on;
    const jumped = this.jumped;
    this.jumped = false;
    // Off the ice and off the ground, not by jumping.
    if (!left || on || snap.grounded || jumped) return;
    const v = snap.velocity;
    const along = (snap.position.x - left.position.x) * left.dir.x + (snap.position.z - left.position.z) * left.dir.z;
    if (v.x * left.dir.x + v.z * left.dir.z <= 0 || along < t.waveLength * left.size / 2 - LIP_MARGIN) return;
    // A bigger ramp throws harder.
    const keep = (t.iceLaunchKeep - 1) * left.size;
    const up = t.iceLaunchUp * (0.5 + 0.5 * left.size);
    ctx.motor.addVelocity(chest.set(v.x * keep, Math.max(0, v.y) + up - v.y, v.z * keep));
    // Powered, so letting go of jump doesn't cut the flight short.
    ctx.motor.requestState('air', { powered: true });
  }
}

export function waterField(ctx: AbilityContext): WaterField {
  return ctx.module<WaterField>(FIELD_ID)!;
}
