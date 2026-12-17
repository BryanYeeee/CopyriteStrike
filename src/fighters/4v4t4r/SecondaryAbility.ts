import { AVATAR_ICONS } from './icons';
import { Group, Vector3 } from 'three';
import { EnergyParticles } from '../../vfx/EnergyParticles';
import { wave } from '../../vfx/water';
import { areAllies } from '../../combat/CombatWorld';
import type { Combatant } from '../../combat/types';
import type { ButtonState } from '../../input/actions';
import { facingDirection } from '../../movement/states/common';
import type { AbilityContext, AbilityModule, AbilityStatus, PresentContext } from '../types';
import { WallAbility } from './WallAbility';
import { ElementRing } from './ElementRing';
import { ELEMENT_TINT, selection } from './ElementSelection';
import { PressGesture } from './PressGesture';
import { attackSection, defenseSection, type AttackTuning, type DefenseTuning } from './tuning';

const impulse = new Vector3();

export class SecondaryAbility implements AbilityModule {
  readonly id = '4v4t4r.secondary';
  readonly visual = new Group();
  private readonly healCue = new EnergyParticles(500);
  private healTarget: Combatant | null = null;
  private healTime = 0;
  private readonly gesture = new PressGesture();
  private readonly shown: AbilityStatus = { label: 'Air Dodge', active: false, cooldown: 0 };
  private defense!: DefenseTuning;
  private attack!: AttackTuning;
  private ring!: ElementRing;
  wall!: WallAbility;
  private dodgeCooldown = 0;
  private ringCooldown = 0;
  private pulse = 0;
  private dodging = 0;

  init(ctx: AbilityContext): void {
    this.defense = ctx.tuning.register(defenseSection, { owner: ctx.def.id });
    this.ring = new ElementRing(this.defense);
    this.wall = new WallAbility(ctx);
    this.visual.add(this.ring.view, this.wall.view, this.healCue.mesh);
  }

  fixedUpdate(ctx: AbilityContext, button: Readonly<ButtonState>, dt: number): void {
    // The primary module registers attack tuning after this module's init.
    this.attack ??= ctx.tuning.sections({ owner: ctx.def.id })
      .find((section) => section.key === `${ctx.def.id}.${attackSection.id}`)!.values as AttackTuning;
    const t = this.defense;
    const selected = selection(ctx);
    const phase = this.gesture.update(button, this.attack.hold, selected.revision);
    this.dodgeCooldown = Math.max(0, this.dodgeCooldown - dt);
    this.ringCooldown = Math.max(0, this.ringCooldown - dt);
    this.dodging = Math.max(0, this.dodging - dt);
    this.healTime = Math.max(0, this.healTime - dt);
    if (this.healTarget && ctx.combat.get(this.healTarget.id) !== this.healTarget) this.healTarget = null;
    this.ring.tick(ctx, dt, this.attack);
    this.shown.active = false;
    this.shown.cooldown = 0;
    this.shown.tint = ELEMENT_TINT[selected.element];

    this.shown.icon = selected.variant === 'blood' ? AVATAR_ICONS.disabled :
      { air: AVATAR_ICONS.dodge, fire: AVATAR_ICONS.ring, water: AVATAR_ICONS.heal, earth: AVATAR_ICONS.wall }[selected.element];
    switch (selected.element) {
      case 'air':
        this.shown.label = 'Air Dodge';
        if (phase === 'tap' && this.dodgeCooldown === 0) {
          impulse.copy(ctx.aim.dir).setY(0);
          if (impulse.lengthSq() < 1e-8) facingDirection(ctx.self.facingYaw, impulse);
          impulse.normalize().multiplyScalar(-t.dodgeSpeed);
          // Arrest a fall, but preserve any faster upward momentum.
          impulse.y = Math.max(0, t.dodgeLift - ctx.self.velocity.y);
          ctx.motor.addVelocity(impulse);
          if (ctx.motor.snapshot.grounded) ctx.motor.requestState('air', { powered: true });
          this.dodgeCooldown = t.dodgeCooldown;
          this.dodging = 0.2;
          ctx.events.emit('ability:used', { ability: this.id, variant: 'airDodge' });
        }
        this.shown.active = this.dodging > 0;
        this.shown.cooldown = this.dodgeCooldown / t.dodgeCooldown;
        break;
      case 'fire':
        this.shown.label = selected.variant === 'lightning' ? 'Shock Ring' : 'Fire Ring';
        if (phase === 'tap' && this.ringCooldown === 0) {
          this.ring.cast(ctx, selected.variant === 'lightning');
          const { x, y, z } = this.ring.origin;
          ctx.events.emit('ability:used', {
            ability: this.id, variant: this.ring.electric ? 'shockRing' : 'fireRing',
            x, y, z, duration: t.ringDuration, radius: t.ringRadius,
          });
          this.ringCooldown = t.ringCooldown;
        }
        this.shown.active = this.ring.remaining > 0;
        this.shown.cooldown = this.ringCooldown / t.ringCooldown;
        break;
      case 'water': {
        this.shown.label = selected.variant === 'blood' ? 'Defense Disabled' : 'Heal';
        if (selected.variant === 'blood') break;
        const target = ctx.aim.target;
        const ally = target && areAllies(ctx.self, target) ? target : null;
        if (phase === 'tap') {
          if (ally) this.heal(ctx, ally, t.allyHeal);
          else if (!target) this.heal(ctx, ctx.self, t.selfHeal);
        }
        const held = phase === 'held' || phase === 'holdStart';
        if (phase === 'holdStart') this.pulse = 0;
        if (held && ally) {
          this.pulse -= dt;
          if (this.pulse <= 1e-8) {
            this.heal(ctx, ally, t.channelHeal * t.healPulse);
            this.pulse += t.healPulse;
          }
          this.shown.active = true;
        }
        break;
      }
      case 'earth':
        this.shown.label = selected.variant === 'metal' ? 'Metal Wall' : 'Earth Wall';
        this.shown.active = this.wall.active;
        if (button.pressed) this.wall.place(selected.variant === 'metal');
        break;
    }
  }

  private heal(ctx: AbilityContext, target: Combatant, amount: number): void {
    if (ctx.combat.heal(target, amount, ctx.self.id) <= 0) return;
    ctx.events.emit('ability:used', { ability: this.id, variant: 'heal' });
    this.healTarget = target;
    this.healTime = 0.35;
  }

  status(): Readonly<AbilityStatus> { return this.shown; }

  present(_ctx: PresentContext, dt: number): void {
    this.ring.present(dt);
    this.wall.present();
    const target = this.healTarget;
    this.healCue.clear();
    if (!target || this.healTime <= 0) return;
    const phase = 1 - this.healTime / 0.35;
    wave(this.healCue, target.position, phase * 6, target.radius * 1.8,
      target.height * (0.4 + phase), 0.16, 1.55, 1 - phase);
    this.healCue.flush();
  }

  reset(): void {
    this.gesture.reset();
    this.ring.reset();
    this.wall.reset();
    this.healCue.clear();
    this.healTarget = null;
    this.healTime = this.pulse = this.dodging = 0;
  }

  dispose(): void {
    this.ring.dispose();
    this.wall.dispose();
    this.healCue.dispose();
  }
}
