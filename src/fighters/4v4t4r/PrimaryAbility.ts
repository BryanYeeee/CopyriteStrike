import { AVATAR_ICONS } from './icons';
import { IcosahedronGeometry, Mesh, MeshBasicMaterial, Vector3 } from 'three';
import { areAllies } from '../../combat/CombatWorld';
import type { ButtonState } from '../../input/actions';
import type { AbilityContext, AbilityModule, AbilityStatus, PresentContext } from '../types';
import { shotDirection, visible } from './aiming';
import { elementProjectiles, SHOT_SPEED, type ElementShot } from './elementProjectiles';
import { ELEMENT_TINT, selection } from './ElementSelection';
import type { SecondaryAbility } from './SecondaryAbility';
import { TECHNIQUE_ID, type TechniqueAbility } from './TechniqueAbility';
import { PressGesture } from './PressGesture';
import { attackSection, type AttackTuning } from './tuning';

const from = new Vector3();
const velocity = new Vector3();
const direction = new Vector3();

export class PrimaryAbility implements AbilityModule {
  readonly id = '4v4t4r.primary';
  readonly visual = new Mesh(new IcosahedronGeometry(1, 1), new MeshBasicMaterial({
    color: 0xff592b, transparent: true, opacity: 0.82, depthWrite: false,
  }));
  private chargeTint = 0xff592b;
  private charge = 0;
  private readonly gesture = new PressGesture();
  private readonly shown: AbilityStatus = { label: 'Windburst', active: false, cooldown: 0 };
  private tuning!: AttackTuning;
  private kinds!: ReturnType<typeof elementProjectiles>;
  private wind = 1;
  private rest = 0;
  private pulse = 0;
  private repeat = 0;
  private exhausted = false;

  init(ctx: AbilityContext): void {
    this.visual.visible = false;
    this.tuning = ctx.tuning.register(attackSection, { owner: ctx.def.id });
    this.kinds = elementProjectiles(ctx, this.tuning);
  }

  fixedUpdate(ctx: AbilityContext, button: Readonly<ButtonState>, dt: number): void {
    const selected = selection(ctx);
    const t = this.tuning;
    const phase = this.gesture.update(button, t.hold, selected.revision);
    const holding = phase === 'holdStart' || phase === 'held';
    const element = selected.element;
    const name = selected.variant === 'base' || selected.variant === 'blood' ? element : selected.variant;
    if (!button.held) this.exhausted = false;
    this.rest = Math.max(0, this.rest - dt);
    if (element !== 'air' || !holding || this.exhausted) {
      if (this.rest === 0) this.wind = Math.min(1, this.wind + dt / t.windRefill);
    }
    this.shown.label = { air: 'Windburst', water: 'Water Ball', fire: 'Fireball', earth: 'Boulder',
      lightning: 'Lightning', metal: 'Metal Ball' }[name];
    this.shown.tint = ELEMENT_TINT[element];
    this.shown.icon = AVATAR_ICONS[selected.variant === 'blood' ? 'blood' : name];
    this.shown.progress = element === 'air' ? this.wind
      : element === 'fire' && holding ? Math.min(1, Math.max(0, (button.heldTime - t.hold) / t.fullCharge)) : undefined;
    this.shown.active = holding;
    this.charge = element === 'fire' && holding ? 0.09 + 0.32 * (this.shown.progress ?? 0) : 0;
    this.chargeTint = name === 'lightning' ? 0xbfdaff : 0xff592b;
    this.shown.cooldown = element === 'air' && this.rest > 0 ? 1 - this.wind : 0;

    if (selected.variant === 'blood') {
      this.blood(ctx, phase, dt);
      return;
    }
    if (phase === 'tap' && !(name === 'air' && this.shoveWall(ctx))) this.shoot(ctx, name);
    if (phase === 'holdRelease' && element === 'fire') {
      this.shoot(ctx, name === 'lightning' ? 'chargedLightning' : 'chargedFire',
        Math.min(1, Math.max(0, (button.heldTime - t.hold) / t.fullCharge)));
    }
    if (!holding) return;
    if (element === 'air') this.thrust(ctx, dt, phase === 'holdStart');
    if (element === 'water' || element === 'earth') {
      this.repeat -= dt;
      if (phase === 'holdStart' || this.repeat <= 1e-8) {
        this.shoot(ctx, name);
        this.repeat = 1 / (element === 'water' ? t.waterRate : t.earthRate)
          + (phase === 'holdStart' ? 0 : this.repeat);
      }
    }
  }

  private blood(ctx: AbilityContext, phase: ReturnType<PressGesture['update']>, dt: number): void {
    this.shown.label = 'Blood Control';
    const t = ctx.module<TechniqueAbility>(TECHNIQUE_ID)!.tuning;
    const target = ctx.aim.target;
    const enemy = target && !areAllies(ctx.self, target) ? target : null;
    if (phase === 'tap' && enemy) {
      ctx.combat.applyEffect(enemy.id, ctx.self.id, { kind: 'root', magnitude: 1, duration: t.rootDuration });
    }
    if (phase === 'holdStart') this.repeat = 0;
    if (phase !== 'holdStart' && phase !== 'held') return;
    this.repeat -= dt;
    if (enemy && this.repeat <= 1e-8) {
      ctx.combat.damagePercent(enemy, t.bloodDamage, ctx.self.id, this.id);
      this.repeat = t.bloodInterval;
    }
  }

  private shoot(ctx: AbilityContext, name: ElementShot, power = 0): void {
    shotDirection(ctx, from, velocity).multiplyScalar(SHOT_SPEED[name]);
    const p = ctx.projectiles.spawn(this.kinds[name], from, velocity, ctx.self.id);
    p.power = power;
    ctx.events.emit('ability:used', { ability: this.id, variant: name, hand: 'R' });
  }

  private shoveWall(ctx: AbilityContext): boolean {
    return ctx.module<SecondaryAbility>('4v4t4r.secondary')?.wall.airShove() ?? false;
  }

  private thrust(ctx: AbilityContext, dt: number, start: boolean): void {
    const t = this.tuning;
    if (this.exhausted || this.wind <= 0) { this.exhausted = true; return; }
    this.wind = Math.max(0, this.wind - dt / t.windDuration);
    this.rest = t.windRest;
    direction.copy(ctx.aim.dir).negate();
    const along = ctx.self.velocity.dot(direction);
    const delta = Math.min(t.windAccel * dt, Math.max(0, t.windSpeed - along));
    ctx.motor.addVelocity(velocity.copy(direction).multiplyScalar(delta));
    if (ctx.motor.snapshot.grounded && direction.y > 0.2) ctx.motor.requestState('air', { powered: true });
    this.pulse -= dt;
    if (!start && this.pulse > 1e-8) return;
    this.pulse = t.windPulse;
    if (this.shoveWall(ctx)) return;
    const target = ctx.combat.findInCone(ctx.aim.origin, ctx.aim.dir, 18, t.windRange, ctx.self.id,
      (enemy) => !areAllies(ctx.self, enemy) && visible(ctx, ctx.aim.origin, enemy));
    if (target) ctx.combat.push(target, ctx.aim.dir, t.windPush);
  }

  status(): Readonly<AbilityStatus> { return this.shown; }

  present({ presenter }: PresentContext): void {
    this.visual.visible = this.charge > 0;
    if (!this.visual.visible) return;
    presenter.getSocket('handR', this.visual.position);
    this.visual.scale.setScalar(this.charge);
    this.visual.material.color.setHex(this.chargeTint);
  }

  reset(): void {
    this.charge = 0;
    this.gesture.reset();
    this.wind = 1;
    this.rest = this.pulse = this.repeat = 0;
    this.exhausted = false;
  }

  dispose(): void {
    this.visual.geometry.dispose();
    this.visual.material.dispose();
  }
}
