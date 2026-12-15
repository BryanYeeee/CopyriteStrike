import { AVATAR_ICONS } from './icons';
import { Group, Mesh, MeshBasicMaterial, TorusGeometry, Vector3 } from 'three';
import { areAllies } from '../../combat/CombatWorld';
import type { Combatant } from '../../combat/types';
import type { ButtonState } from '../../input/actions';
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
  private readonly healCue = new Mesh(new TorusGeometry(0.5, 0.024, 6, 24), new MeshBasicMaterial({
    color: 0x72e8e8, transparent: true, opacity: 0.85, depthWrite: false,
  }));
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
    this.healCue.rotation.x = Math.PI / 2;
    this.healCue.visible = false;
    this.visual.add(this.ring.view, this.wall.view, this.healCue);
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
    this.wall.tick(dt, this.attack.hold);
    this.shown.active = false;
    this.shown.cooldown = 0;
    this.shown.tint = ELEMENT_TINT[selected.element];

    this.shown.icon = selected.variant === 'blood' ? AVATAR_ICONS.disabled :
      { air: AVATAR_ICONS.dodge, fire: AVATAR_ICONS.ring, water: AVATAR_ICONS.heal, earth: AVATAR_ICONS.wall }[selected.element];
    switch (selected.element) {
      case 'air':
        this.shown.label = 'Air Dodge';
        if (phase === 'tap' && this.dodgeCooldown === 0) {
          impulse.copy(ctx.aim.dir).setY(0).normalize().multiplyScalar(-t.dodgeSpeed);
          ctx.motor.addVelocity(impulse);
          this.dodgeCooldown = t.dodgeCooldown;
          this.dodging = 0.2;
        }
        this.shown.active = this.dodging > 0;
        this.shown.cooldown = this.dodgeCooldown / t.dodgeCooldown;
        break;
      case 'fire':
        this.shown.label = selected.variant === 'lightning' ? 'Shock Ring' : 'Fire Ring';
        if (phase === 'tap' && this.ringCooldown === 0) {
          this.ring.cast(ctx, selected.variant === 'lightning');
          ctx.events.emit('ability:used', { ability: this.id, variant: this.ring.electric ? 'shockRing' : 'fireRing' });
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
        if (phase === 'tap') this.wall.place(selected.variant === 'metal');
        this.shown.active = this.wall.active;
        this.shown.cooldown = this.wall.cooldownShare;
        break;
    }
  }

  private heal(ctx: AbilityContext, target: Combatant, amount: number): void {
    if (ctx.combat.heal(target, amount, ctx.self.id) <= 0) return;
    this.healTarget = target;
    this.healTime = 0.35;
  }

  status(): Readonly<AbilityStatus> { return this.shown; }

  present(_ctx: PresentContext, dt: number): void {
    this.ring.present(dt);
    this.wall.present();
    const target = this.healTarget;
    this.healCue.visible = this.healTime > 0 && !!target;
    if (!target || !this.healCue.visible) return;
    const phase = 1 - this.healTime / 0.35;
    this.healCue.position.copy(target.position).y += 0.15 + target.height * 0.8 * phase;
    this.healCue.scale.setScalar(1 + 0.4 * phase);
    this.healCue.material.opacity = 0.85 * (1 - phase);
  }

  reset(): void {
    this.gesture.reset();
    this.ring.reset();
    this.wall.reset();
    this.healTarget = null;
    this.healTime = this.pulse = this.dodging = 0;
  }

  dispose(): void {
    this.ring.dispose();
    this.wall.dispose();
    this.healCue.geometry.dispose();
    this.healCue.material.dispose();
  }
}
