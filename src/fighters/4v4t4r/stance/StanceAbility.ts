import { Group, Vector3 } from 'three';
import { areAllies } from '../../../combat/CombatWorld';
import { chestOf } from '../../../combat/hitTests';
import type { Combatant, HitSpec } from '../../../combat/types';
import type { ButtonState } from '../../../input/actions';
import { Cooldown } from '../../Cooldown';
import type { AbilityContext, AbilityModule, AbilityStatus, PresentContext } from '../../types';
import { ELEMENT_TINT, selection } from '../ElementSelection';
import { AVATAR_ICONS } from '../icons';
import type { Element } from '../movementProfiles';
import { waterField } from '../water/WaterField';
import { Halo } from './Halo';
import { Smoke } from './Smoke';
import { Tide } from './Tide';

export const STANCE_ID = '4v4t4r.stance';
/** The landing speed that gives the biggest impact (m/s). */
const FULL_IMPACT = 45;
const STANCES = {
  air: { label: 'Tailwind', icon: AVATAR_ICONS.tailwind },
  water: { label: 'Tide Ring', icon: AVATAR_ICONS.tide },
  earth: { label: 'Stone Armour', icon: AVATAR_ICONS.armour },
  fire: { label: 'Fire Halo', icon: AVATAR_ICONS.halo },
};
/** The stances built so far. */
const READY: ReadonlySet<Element> = new Set(['air', 'water', 'earth', 'fire']);

const out = new Vector3();
const chest = new Vector3();
const puff = new Vector3();
/** Clouds in a smoke ring, and how far out they sit. */
const RING_CLOUDS = 8;
const RING_AT = 0.7;
const RING_PUSH = 6;

/** 3: a stance of the current element. It outlasts element switches. */
export class StanceAbility implements AbilityModule {
  readonly id = STANCE_ID;
  private readonly shown: AbilityStatus = { label: '', cooldown: 0, active: false };
  private readonly cooldown = new Cooldown();
  private context!: AbilityContext;
  private left = 0;
  private off: () => void = () => {};
  readonly smoke = new Smoke();
  tide!: Tide;
  halo!: Halo;
  /** Where each steaming wave last left a cloud. */
  private readonly steamed = new Map<number, Vector3>();
  readonly visual = new Group();

  init(ctx: AbilityContext): void {
    this.context = ctx;
    const t = selection(ctx).stanceTuning;
    this.smoke.init(t, ctx.combat, ctx.self.id);
    this.tide = new Tide(t, this.smoke);
    this.halo = new Halo(t);
    this.visual.add(this.smoke.mesh, this.tide.visual, this.halo.visual);
    this.off = ctx.events.on('movement:landed', ({ impactSpeed }) => this.impact(ctx, impactSpeed));
  }

  fixedUpdate(ctx: AbilityContext, button: Readonly<ButtonState>, dt: number): void {
    const chosen = selection(ctx);
    this.cooldown.tick(dt);
    if (chosen.stance) {
      this.left -= dt;
      if (this.left <= 1e-9) this.end(ctx);
    }
    this.smoke.tick(dt);
    this.tide.tick(ctx, chosen.effective === 'water', dt);
    this.halo.tick(ctx, chosen.effective === 'fire', dt);
    if (chosen.effective === 'fire') this.steam(ctx);
    if (!button.pressed || !this.cooldown.ready || !READY.has(chosen.element) || !ctx.gate.allows('stance')) return;
    if (chosen.stance) this.end(ctx);
    this.left = chosen.stanceTuning.stanceDuration;
    this.cooldown.start(chosen.stanceTuning.stanceCooldown);
    chosen.setStance(chosen.element);
    ctx.events.emit('ability:used', { ability: STANCE_ID, variant: chosen.element });
  }

  /** Waves cross the halo and boil: a trail of cloud behind each. */
  private steam(ctx: AbilityContext): void {
    const spacing = selection(ctx).stanceTuning.steamSpacing;
    for (const wave of waterField(ctx).waves.all) {
      if (wave.state !== 'moving') continue;
      let last = this.steamed.get(wave.serial);
      if (!last) this.steamed.set(wave.serial, last = new Vector3().copy(wave.position));
      if (last.distanceTo(wave.position) < spacing) continue;
      last.copy(wave.position);
      puff.copy(wave.position).y += 1;
      this.smoke.add(puff);
    }
  }

  /** Stone armour: a hard enough landing shakes the ground. */
  impact(ctx: AbilityContext, speed: number, flat = false): void {
    const chosen = selection(ctx);
    const t = chosen.stanceTuning;
    if (chosen.effective !== 'earth' || speed < t.impactMinSpeed) return;
    const share = Math.min(1, (speed - t.impactMinSpeed) / Math.max(1, FULL_IMPACT - t.impactMinSpeed));
    const radius = t.impactRadiusMin + (t.impactRadiusMax - t.impactRadiusMin) * share;
    const hit: HitSpec = {
      damage: t.impactDamageMin + (t.impactDamageMax - t.impactDamageMin) * share,
      baseKnockback: 10, knockbackGrowth: 10, launchAngle: 50,
    };
    const at = ctx.self.position;
    for (const c of ctx.combat.all) {
      if (c.id === ctx.self.id || areAllies(ctx.self, c)) continue;
      out.set(c.position.x - at.x, 0, c.position.z - at.z);
      if (out.length() - c.radius > radius || Math.abs(c.position.y - at.y) > 2) continue;
      if (out.lengthSq() < 1e-6) out.set(0, 0, -1);
      ctx.combat.dealHit(c, hit, out.normalize(), ctx.self.id, '4v4t4r.armourImpact', chestOf(c, chest));
    }
    ctx.events.emit('ability:used', { ability: STANCE_ID, variant: flat ? 'impactFlat' : 'impact', duration: radius });
  }

  /** Fire with the Water stance: no flames, only a push and a donut of smoke. */
  smokeRing(ctx: AbilityContext, at: Vector3, radius: number, count = RING_CLOUDS, size = 1): void {
    for (const c of ctx.combat.all) {
      if (c.id === ctx.self.id || areAllies(ctx.self, c)) continue;
      out.set(c.position.x - at.x, 0, c.position.z - at.z);
      if (out.length() - c.radius > radius || Math.abs(c.position.y - at.y) > 2) continue;
      if (out.lengthSq() < 1e-6) out.set(0, 0, -1);
      ctx.combat.push(c, out.normalize(), RING_PUSH);
    }
    for (let i = 0; i < count; i++) {
      const angle = (i / count) * Math.PI * 2;
      // A big ring is two deep.
      const depth = count > RING_CLOUDS && i % 2 ? 0.55 : 1;
      puff.set(Math.cos(angle), 0, Math.sin(angle)).multiplyScalar(radius * RING_AT * depth).add(at);
      puff.y += size;
      this.smoke.add(puff, size);
    }
  }

  /** Enemies the smoke hides from others are filled in for her. */
  revealFill(c: Combatant): boolean {
    return !areAllies(this.context.self, c) && this.smoke.hides(this.context.aim.origin, chestOf(c, chest));
  }

  present(ctx: PresentContext, frameDt: number): void {
    this.smoke.present(frameDt);
    this.tide.present(ctx.presenter.root.position, selection(this.context).effective === 'water', frameDt);
    this.halo.present(ctx.presenter.root.position, selection(this.context).effective === 'fire', frameDt);
  }

  status(): Readonly<AbilityStatus> {
    const chosen = selection(this.context);
    // While one is on, the tile is that element's.
    const element = chosen.stance ?? chosen.element;
    this.shown.label = STANCES[element].label;
    this.shown.icon = STANCES[element].icon;
    this.shown.tint = ELEMENT_TINT[element];
    this.shown.active = chosen.stance !== null;
    this.shown.timer = chosen.stance ? this.left : undefined;
    this.shown.cooldown = this.cooldown.share;
    return this.shown;
  }

  reset(): void {
    this.end(this.context);
    this.cooldown.start(0);
    this.smoke.reset();
    this.tide.reset();
    this.halo.reset();
    this.steamed.clear();
  }

  dispose(): void {
    this.off();
    this.smoke.dispose();
    this.tide.dispose();
    this.halo.dispose();
  }

  private end(ctx: AbilityContext): void {
    if (!selection(ctx).stance) return;
    selection(ctx).setStance(null);
    this.left = 0;
    ctx.events.emit('ability:used', { ability: STANCE_ID, variant: 'end' });
  }
}
