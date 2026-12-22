import { STANCE_ID, type StanceAbility } from '../stance/StanceAbility';
import { Group, Vector3 } from 'three';
import type { ButtonState } from '../../../input/actions';
import { SOLIDS } from '../../../physics/collisionGroups';
import { createHit } from '../../../physics/PhysicsWorld';
import { Cooldown } from '../../Cooldown';
import type { AbilityContext, AbilityStatus, PresentContext } from '../../types';
import type { ElementMove } from '../elementMove';
import { ELEMENT_TINT, selection } from '../ElementSelection';
import { AVATAR_ICONS } from '../icons';
import type { GesturePhase } from '../../PressGesture';
import { DiveMove } from './DiveMove';
import { FireRing } from './FireRing';

const probe = new Vector3();
const DOWN = new Vector3(0, -1, 0);
const below = createHit();

/** Fire's RMB: a clap and its ring from the ground or just above it, the dive from higher up. */
export class ClapMove implements ElementMove {
  /** Shared with the fire dive. */
  private readonly cooldown = new Cooldown();
  private readonly ring: FireRing;
  private readonly dive: DiveMove;
  readonly visual = new Group();
  private readonly shown: AbilityStatus = {
    label: 'Fire Clap', cooldown: 0, active: false, icon: AVATAR_ICONS.fire, tint: ELEMENT_TINT.fire,
  };
  private readonly context: AbilityContext;
  /** Seconds into the windup, or null. */
  private windup: number | null = null;

  constructor(ctx: AbilityContext) {
    this.context = ctx;
    const t = () => selection(ctx).fire;
    this.ring = new FireRing({
      ability: '4v4t4r.clap',
      radius: (v) => v.clapRadius,
      time: (v) => v.clapTime,
      thickness: (v) => v.clapThickness,
      height: (v) => v.clapHeight,
      grain: 1,
      hit: {
        get damage() { return t().clapDamage; },
        get baseKnockback() { return t().clapBase; },
        get knockbackGrowth() { return t().clapGrowth; },
        get launchAngle() { return t().clapAngle; },
      },
    });
    this.dive = new DiveMove(ctx, this.cooldown);
    this.visual.add(this.ring.mesh, this.dive.visual);
  }

  tick(ctx: AbilityContext, dt: number): void {
    this.cooldown.tick(dt);
    const t = selection(ctx).fire;
    this.ring.tick(ctx, t, dt);
    this.dive.tick(ctx, dt);
    if (this.windup !== null) {
      this.windup += dt;
      if (this.windup >= t.clapWindup - 1e-9) this.release(ctx);
    }
    this.shown.cooldown = this.cooldown.share;
    this.shown.active = this.windup !== null || this.ring.travelling;
  }

  update(ctx: AbilityContext, _phase: GesturePhase, button: Readonly<ButtonState>): void {
    const high = this.highEnough(ctx);
    const { stance } = selection(ctx);
    this.shown.label = stance === 'fire' ? 'Halo Burst' : stance === 'water' ? 'Smoke Ring' : high ? 'Fire Dive' : 'Fire Clap';
    if (!button.pressed || this.windup !== null || !this.cooldown.ready) return;
    if (!ctx.gate.allows('secondary') || !ctx.gate.allows('clap') || !ctx.gate.allows('clap')) return;
    if (high) {
      this.dive.start(ctx);
      return;
    }
    this.windup = 0;
    this.shown.active = true;
    ctx.gate.begin('clap', () => this.cancel(ctx));
    ctx.events.emit('ability:used', {
      ability: '4v4t4r.secondary', variant: 'clap', duration: selection(ctx).fire.clapWindup,
    });
  }

  /** A switch or a hit before the hands meet loses the clap; a ring already out carries on. */
  cancel(ctx: AbilityContext): void {
    if (this.windup === null) return;
    this.windup = null;
    this.shown.active = false;
    ctx.gate.end('clap');
  }

  reset(): void {
    this.windup = null;
    this.shown.active = false;
    this.ring.reset();
    this.dive.reset();
  }

  present(_ctx: PresentContext, frameDt: number): void {
    const t = selection(this.context).fire;
    this.ring.present(t, frameDt);
    this.dive.present(t, frameDt);
  }

  status(): Readonly<AbilityStatus> { return this.shown; }

  private highEnough(ctx: AbilityContext): boolean {
    if (ctx.motor.snapshot.grounded) return false;
    const height = selection(ctx).fire.diveMinHeight;
    probe.copy(ctx.self.position).y += 0.05;
    return !ctx.physics.raycast(probe, DOWN, height + 0.05, SOLIDS, below);
  }

  private release(ctx: AbilityContext): void {
    this.windup = null;
    this.cooldown.start(selection(ctx).fire.ringCooldown);
    ctx.gate.end('clap');
    const chosen = selection(ctx);
    if (chosen.stance === 'water') {
      const at = ctx.self.position.clone();
      this.ring.quenchAt(chosen.stanceTuning.tideRadius, () => {
        ctx.module<StanceAbility>(STANCE_ID)!.smokeRing(ctx, at, chosen.fire.clapRadius);
      });
    } else this.ring.quenchAt(Infinity, null);
    if (chosen.stance === 'fire') {
      const s = chosen.stanceTuning;
      this.ring.launchFrom(s.haloRadius, s.burstReach, s.burstSlow);
      ctx.module<StanceAbility>(STANCE_ID)!.halo.spend();
    } else this.ring.launchFrom(null);
    this.ring.start(ctx, chosen.fire, ctx.self.position);
  }
}
