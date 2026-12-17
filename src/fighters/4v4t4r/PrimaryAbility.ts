import { AVATAR_ICONS } from './icons';
import { Group, Vector3 } from 'three';
import { areAllies } from '../../combat/CombatWorld';
import type { ButtonState } from '../../input/actions';
import type { AbilityContext, AbilityModule, AbilityStatus, PresentContext } from '../types';
import { angleToPoint } from '../../combat/hitTests';
import { aimingAtGround, shotDirection, visible } from './aiming';
import { elementProjectiles, SHOT_SPEED, type ElementShot } from './elementProjectiles';
import { ELEMENT_TINT, selection } from './ElementSelection';
import type { SecondaryAbility } from './SecondaryAbility';
import { TECHNIQUE_ID, type TechniqueAbility } from './TechniqueAbility';
import { WaterCast } from './vfx/WaterCast';
import { WindCast } from './vfx/WindCast';
import { FireCast } from './vfx/FireCast';
import { BLOOD_CONTROL, BloodControlState } from './BloodControlState';
import { PressGesture } from './PressGesture';
import { attackSection, type AttackTuning } from './tuning';

const from = new Vector3();
const velocity = new Vector3();
const center = new Vector3();

export class PrimaryAbility implements AbilityModule {
  readonly id = '4v4t4r.primary';
  private readonly cast = new FireCast();
  private readonly water = new WaterCast();
  private readonly gust = new WindCast();
  private windCharge: number | undefined;
  readonly visual = new Group();
  private lightning = false;
  private channeling = false;
  private charge = 0;
  private readonly gesture = new PressGesture();
  private readonly shown: AbilityStatus = { label: 'Windburst', active: false, cooldown: 0 };
  private tuning!: AttackTuning;
  private kinds!: ReturnType<typeof elementProjectiles>;
  private repeat = 0;

  init(ctx: AbilityContext): void {
    ctx.motor.registerState(new BloodControlState());
    this.visual.add(this.cast.mesh, this.gust.mesh, this.water.mesh);
    this.tuning = ctx.tuning.register(attackSection, { owner: ctx.def.id });
    this.kinds = elementProjectiles(ctx, this.tuning, this.cast.impact, this.water.splash, this.gust.impact);
  }

  fixedUpdate(ctx: AbilityContext, button: Readonly<ButtonState>, dt: number): void {
    const selected = selection(ctx);
    const t = this.tuning;
    const phase = this.gesture.update(button, t.hold, selected.revision);
    const holding = phase === 'holdStart' || phase === 'held';
    const snapshot = ctx.motor.snapshot;
    if (selected.variant === 'blood' && button.pressed && button.held) {
      ctx.motor.requestState(BLOOD_CONTROL);
    } else if (snapshot.stateId === BLOOD_CONTROL && (!button.held || selected.variant !== 'blood' || phase === 'cancel')) {
      ctx.motor.requestState(snapshot.grounded ? 'ground' : 'air', { powered: true });
    }
    const element = selected.element;
    const name = selected.variant === 'base' || selected.variant === 'blood' ? element : selected.variant;
    this.shown.label = { air: 'Windburst', water: 'Water Ball', fire: 'Fireball', earth: 'Boulder',
      lightning: 'Lightning', metal: 'Metal Ball' }[name];
    this.shown.tint = ELEMENT_TINT[element];
    this.shown.icon = AVATAR_ICONS[selected.variant === 'blood' ? 'blood' : name];
    const duration = element === 'air' ? t.windCharge : t.fullCharge;
    const power = Math.min(1, Math.max(0, (button.heldTime - t.hold) / duration));
    const charging = holding && (element === 'air' || element === 'fire');
    this.shown.progress = charging ? power : undefined;
    this.shown.active = holding;
    this.water.channel = null;
    const channeling = charging || (holding && selected.variant === 'blood');
    if (channeling !== this.channeling) {
      this.channeling = channeling;
      ctx.events.emit('ability:charging', { ability: this.id, active: channeling });
    }
    this.windCharge = charging && element === 'air' ? power : undefined;
    this.charge = charging && element === 'fire' ? 0.09 + 0.32 * power : 0;
    this.lightning = name === 'lightning';

    const wall = ctx.module<SecondaryAbility>('4v4t4r.secondary')?.wall;
    if (wall?.control(button, phase, dt)) return;
    if (selected.variant === 'blood') {
      this.blood(ctx, phase, dt);
      return;
    }
    if (phase === 'tap') {
      if (name === 'air') this.gust.launch(1.4, 1, ctx.aim.dir);
      if (name !== 'air' || !this.shoveWall(ctx)) this.shoot(ctx, name);
    }
    if (phase === 'holdRelease' && element === 'fire') {
      this.shoot(ctx, name === 'lightning' ? 'chargedLightning' : 'chargedFire',
        power);
    }
    if (phase === 'holdRelease' && element === 'air') this.windburst(ctx, power);
    if (!holding) return;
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
    if (phase === 'tap') {
      ctx.events.emit('ability:used', { ability: this.id, variant: 'blood' });
    }
    if (phase === 'tap' && enemy) {
      this.water.bind(enemy, t.rootDuration);
      ctx.combat.applyEffect(enemy.id, ctx.self.id, { kind: 'root', magnitude: 1, duration: t.rootDuration });
    }
    if (phase === 'holdStart') this.repeat = 0;
    if (phase !== 'holdStart' && phase !== 'held') return;
    this.repeat -= dt;
    if (!enemy) return;
    // Refresh every simulation step, independently of the damage pulse interval.
    this.water.channel = enemy;
    ctx.combat.applyEffect(enemy.id, ctx.self.id, { kind: 'root', magnitude: 1, duration: dt });
    if (this.repeat <= 1e-8) {
      ctx.combat.damagePercent(enemy, t.bloodDamage, ctx.self.id, this.id);
      this.repeat = t.bloodInterval;
    }
  }

  private shoot(ctx: AbilityContext, name: ElementShot, power = 0): void {
    shotDirection(ctx, from, velocity).multiplyScalar(SHOT_SPEED[name]);
    const p = ctx.projectiles.spawn(this.kinds[name], from, velocity, ctx.self.id, power);
    if (p.kind.look === 'bolt' || p.kind.look === 'flame') this.cast.launch(p.kind.look === 'bolt', power);
    ctx.events.emit('ability:used', { ability: this.id, variant: name, hand: 'R', charge: power });
  }

  private shoveWall(ctx: AbilityContext, power = 0): boolean {
    return ctx.module<SecondaryAbility>('4v4t4r.secondary')?.wall.airShove(power) ?? false;
  }

  private windburst(ctx: AbilityContext, power: number): void {
    const t = this.tuning;
    const { origin, dir, distance } = ctx.aim;
    const lift = aimingAtGround(ctx);
    const strength = 0.35 + 0.65 * power;
    const halfAngle = t.windCone * Math.PI / 360;
    const reach = Math.min(distance, t.windRange);
    this.gust.launch(reach, strength, dir, lift ? 0 : halfAngle);
    ctx.events.emit('ability:used', { ability: this.id, variant: 'air', hand: 'R', radius: reach, charge: power });
    if (lift) {
      const boost = Math.max(0, t.windSpeed * strength - ctx.self.velocity.y);
      ctx.motor.addVelocity(velocity.set(0, boost, 0));
      if (ctx.motor.snapshot.grounded) ctx.motor.requestState('air', { powered: true });
      this.gust.impact(ctx.aim.point, dir);
      return;
    }
    if (this.shoveWall(ctx, power)) return;
    for (const enemy of ctx.combat.all) {
      if (enemy.id === ctx.self.id || areAllies(ctx.self, enemy)) continue;
      center.copy(enemy.position).y += enemy.height / 2;
      if (center.distanceTo(origin) > t.windRange || angleToPoint(origin, dir, center) > halfAngle) continue;
      if (!visible(ctx, origin, enemy)) continue;
      ctx.combat.push(enemy, dir, t.windPush * strength);
      this.gust.impact(center, dir);
    }
  }

  status(): Readonly<AbilityStatus> { return this.shown; }

  present(ctx: PresentContext, dt: number): void {
    this.cast.update(ctx, dt, this.charge, this.lightning);
    this.gust.update(ctx, dt, this.windCharge);
    this.water.update(dt);
    this.visual.visible = this.cast.mesh.visible || this.gust.mesh.visible || this.water.mesh.visible;
  }

  reset(): void {
    this.channeling = false;
    this.charge = 0;
    this.cast.reset();
    this.gust.reset();
    this.water.reset();
    this.windCharge = undefined;
    this.visual.visible = false;
    this.gesture.reset();
    this.repeat = 0;
  }

  dispose(): void {
    this.cast.dispose();
    this.gust.dispose();
    this.water.dispose();
  }
}
