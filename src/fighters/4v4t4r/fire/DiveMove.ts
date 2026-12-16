import { Group, Vector3 } from 'three';
import { areAllies } from '../../../combat/CombatWorld';
import { chestOf } from '../../../combat/hitTests';
import { facingDirection } from '../../../movement/states/common';
import type { Cooldown } from '../../Cooldown';
import type { AbilityContext } from '../../types';
import { selection } from '../ElementSelection';
import { STANCE_ID, type StanceAbility } from '../stance/StanceAbility';
import { applyBurn } from './burn';
import { DIVE_ID, DiveState, type DiveControl } from './DiveState';
import { FireRing } from './FireRing';
import type { FireTuning } from './tuning';
import { ElementCurtain } from '../vfx/elementCurtain';

const up = new Vector3(0, 1, 0);
const chest = new Vector3();
/** How long the pillar of fire stands over the crater (s). */
const PILLAR_TIME = 0.3;

/** The airborne RMB: the dive itself, then a core pop and a big ring where she lands. */
export class DiveMove implements DiveControl {
  private readonly ring: FireRing;
  private readonly popped = new Set<string>();
  private readonly pillar = new ElementCurtain();
  readonly visual = new Group();
  private pillarLeft = 0;
  private power = 0;

  constructor(private readonly context: AbilityContext, private readonly cooldown: Cooldown) {
    const t = () => selection(context).fire;
    this.ring = new FireRing({
      ability: '4v4t4r.slam',
      radius: (v) => v.slamRadius,
      time: (v) => v.slamTime,
      thickness: (v) => v.slamThickness,
      height: (v) => v.slamHeight,
      grain: 2,
      hit: {
        get damage() { return t().slamDamage; },
        get baseKnockback() { return t().slamBase; },
        get knockbackGrowth() { return t().slamGrowth; },
        get launchAngle() { return t().slamAngle; },
      },
    });
    context.motor.registerState(new DiveState(selection(context).fire, context.physics, this));
    this.visual.add(this.ring.mesh, this.pillar.mesh);
    this.pillar.mesh.visible = false;
  }

  /** At the crosshair, never shallower than `diveMinAngle` below level. */
  aim(out: Vector3): void {
    const ctx = this.context;
    out.copy(ctx.aim.point).sub(ctx.self.position);
    if (out.dot(ctx.aim.dir) <= 0) out.copy(ctx.aim.dir);
    let flat = Math.hypot(out.x, out.z);
    const least = (selection(ctx).fire.diveMinAngle * Math.PI) / 180;
    if (Math.atan2(-out.y, flat) < least) {
      if (flat < 1e-6) {
        facingDirection(ctx.self.facingYaw, out);
        flat = 1;
      }
      out.y = -Math.tan(least) * flat;
    }
    out.normalize();
  }

  start(ctx: AbilityContext): void {
    ctx.motor.requestState(DIVE_ID);
    ctx.events.emit('ability:used', { ability: '4v4t4r.secondary', variant: 'fireDive' });
  }

  tick(ctx: AbilityContext, dt: number): void {
    this.ring.tick(ctx, selection(ctx).fire, dt);
  }

  reset(): void {
    this.ring.reset();
    this.pillarLeft = 0;
    this.pillar.mesh.visible = false;
  }

  present(t: FireTuning, frameDt: number): void {
    this.ring.present(t, frameDt);
    this.pillarLeft = Math.max(0, this.pillarLeft - frameDt);
    this.pillar.mesh.visible = this.pillarLeft > 0;
    if (this.pillarLeft <= 0) return;
    const spread = 1 - this.pillarLeft / PILLAR_TIME;
    // A thin wall racing outward, so the landing itself stays in view.
    this.pillar.update(frameDt, this.pillarLeft, t.slamCoreRadius * (1.6 + 2 * spread), 0.3,
      3 + 4 * this.power, false, 1.2);
  }

  impact(at: Vector3, drop: number): void {
    const ctx = this.context;
    const t = selection(ctx).fire;
    const span = Math.max(0.1, t.slamDropMax - t.slamDropMin);
    this.power = Math.min(1, Math.max(0, (drop - t.slamDropMin) / span));
    this.cooldown.start(t.ringCooldown);
    this.popped.clear();
    const hit = {
      damage: t.slamCoreDamage, baseKnockback: 0, knockbackGrowth: 0, launchAngle: 90, fixedLaunch: t.slamCorePop,
    };
    for (const c of ctx.combat.all) {
      if (c.id === ctx.self.id || areAllies(ctx.self, c)) continue;
      const distance = Math.hypot(c.position.x - at.x, c.position.z - at.z);
      if (distance - c.radius > t.slamCoreRadius || Math.abs(c.position.y - at.y) > t.slamHeight) continue;
      this.popped.add(c.id);
      ctx.combat.dealHit(c, hit, up, ctx.self.id, '4v4t4r.slamCore', chestOf(c, chest));
      applyBurn(ctx, t, c.id);
    }
    // Stone armour lands its own blow on top.
    ctx.module<StanceAbility>(STANCE_ID)?.impact(ctx, t.diveSpeed, true);
    const chosen = selection(ctx);
    if (chosen.stance === 'water') {
      const power = this.power;
      const centre = at.clone();
      this.ring.quenchAt(chosen.stanceTuning.tideRadius, () => {
        ctx.module<StanceAbility>(STANCE_ID)!.smokeRing(ctx, centre, t.slamRadius * (1 + power * t.slamHighScale),
          Math.round(16 + 16 * power), 1.2 + 0.8 * power);
      });
    } else this.ring.quenchAt(Infinity, null);
    if (chosen.stance === 'fire') {
      const s = chosen.stanceTuning;
      this.ring.launchFrom(s.haloRadius, s.burstReach, s.burstSlow);
      ctx.module<StanceAbility>(STANCE_ID)!.halo.spend();
    } else this.ring.launchFrom(null);
    this.ring.start(ctx, t, at, this.popped, this.power, t.slamHighScale);
    this.pillar.reset();
    this.pillar.mesh.position.copy(at);
    this.pillarLeft = PILLAR_TIME;
    const blast = t.slamCoreRadius * 1.6;
    ctx.events.emit('combat:explosion', { x: at.x, y: at.y + 0.3, z: at.z, radius: blast });
    // A long fall throws up a crown of blasts around the crater.
    const crown = Math.round(6 * this.power);
    for (let i = 0; i < crown; i++) {
      const angle = (i / crown) * Math.PI * 2;
      // The crown lands far out, clear of her.
      const out = t.slamRadius * (0.55 + 0.35 * this.power);
      ctx.events.emit('combat:explosion', {
        x: at.x + Math.cos(angle) * out, y: at.y + 0.2, z: at.z + Math.sin(angle) * out, radius: blast * 0.45,
      });
    }
    ctx.events.emit('ability:used', { ability: '4v4t4r.secondary', variant: 'fireSlam' });
  }
}
