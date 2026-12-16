import type { ButtonState } from '../../input/actions';
import type { AbilityContext, AbilityModule, AbilityStatus } from '../types';
import { airSection, type AirTuning } from './air/tuning';
import { DIVE_ID } from './fire/DiveState';
import { fireSection, type FireTuning } from './fire/tuning';
import { earthSection, type EarthTuning } from './earth/tuning';
import { stanceSection, type StanceTuning } from './stance/tuning';
import { AVATAR_ICONS } from './icons';
import { createElementProfiles, ELEMENTS, type Element } from './movementProfiles';
import { elementMovementSection, type ElementMovementTuning } from './tuning';

export const ELEMENT_ID = '4v4t4r.element';
export const ELEMENT_TINT: Record<Element, string> = {
  air: '#ffbe63', water: '#55b9fa', earth: '#76ba69', fire: '#ff5145',
};
export const AVATAR_TINT = '#ffd86b';
const AVATAR_THEME = { key: 'avatar-state', accent: AVATAR_TINT };
export const title = (value: string): string => value.charAt(0).toUpperCase() + value.slice(1);

export class ElementSelection implements AbilityModule {
  readonly id = ELEMENT_ID;
  readonly inputWhileControlled = true;
  readonly icon = AVATAR_ICONS.cycle;
  private readonly theme = { key: 'avatar-air', accent: ELEMENT_TINT.air };
  private readonly shown: AbilityStatus = { label: 'Air', cooldown: 0, active: false };
  element: Element = 'air';
  /** Bumps on every change, so held presses can tell they belong to another element. */
  revision = 0;
  /** This tick's slow-down from casting; moves lower it with `slow`. */
  castSpeed = 1;
  /** Friction underfoot: below 1 on ice. */
  grip = 1;
  /** The stance that is on, if any. */
  stance: Element | null = null;
  stanceTuning!: StanceTuning;
  /** The Avatar State pauses what a stance does; its timer runs on. */
  suspended = false;
  private falling: () => boolean = () => false;
  /** Jet fuel burnt; kept here so the Air stance can rescale it with the tank. */
  readonly jet = { spent: 0 };
  tuning!: ElementMovementTuning;
  /** The Air section, shared by every Air move. */
  air!: AirTuning;
  fire!: FireTuning;
  earth!: EarthTuning;
  private profiles!: ReturnType<typeof createElementProfiles>;
  private applied = false;

  init(ctx: AbilityContext): void {
    this.tuning = ctx.tuning.register(elementMovementSection, { owner: ctx.def.id });
    this.air = ctx.tuning.register(airSection, { owner: ctx.def.id });
    this.fire = ctx.tuning.register(fireSection, { owner: ctx.def.id });
    this.earth = ctx.tuning.register(earthSection, { owner: ctx.def.id });
    this.stanceTuning = ctx.tuning.register(stanceSection, { owner: ctx.def.id });
    this.falling = () => ctx.motor.snapshot.velocity.y < 0;
    this.profiles = createElementProfiles(ctx.movement, this.tuning, () => this.castSpeed, () => this.grip, {
      gravity: () => this.effective === 'air' ? this.stanceTuning.airGravity
        : this.effective === 'earth' && this.falling() ? this.stanceTuning.earthGravity : 1,
      fall: () => this.effective === 'air' ? this.stanceTuning.airFall
        : this.effective === 'earth' ? this.stanceTuning.earthFall : 1,
      control: () => this.effective === 'air' ? this.stanceTuning.airControl : 1,
    });
    this.show('air');
  }

  fixedUpdate(ctx: AbilityContext, button: Readonly<ButtonState>): void {
    this.castSpeed = 1;
    // The dive can't be switched out of; the press is dropped.
    if (button.pressed && ctx.motor.snapshot.stateId !== DIVE_ID) {
      const step = ctx.intents.slideHeld ? ELEMENTS.length - 1 : 1;
      this.show(ELEMENTS[(ELEMENTS.indexOf(this.element) + step) % ELEMENTS.length]!);
    }
    const step = ctx.intents.slideHeld ? ELEMENTS.length - 1 : 1;
    this.shown.sub = AVATAR_ICONS[ELEMENTS[(ELEMENTS.indexOf(this.element) + step) % ELEMENTS.length]!];
    if (this.applied) return;
    ctx.motor.useTuning(this.profiles[this.element]);
    this.applied = true;
    ctx.events.emit('ability:used', { ability: this.id, variant: this.element });
  }

  /** The stance whose effects apply now. */
  get effective(): Element | null {
    return this.suspended ? null : this.stance;
  }

  /** Jet fuel in the tank, the Air stance counted. */
  get jetFuel(): number {
    return this.air.jetFuel * (this.stance === 'air' ? this.stanceTuning.airFuel : 1);
  }

  /** How much of its flying speed the armour leaves her. */
  get flight(): number {
    return this.stance === 'earth' ? this.stanceTuning.armourFlight : 1;
  }

  /** The tank changes size; the share left in it stays. */
  setStance(stance: Element | null): void {
    const before = this.jetFuel;
    this.stance = stance;
    this.jet.spent *= this.jetFuel / before;
  }

  /** The slowest cast wins. */
  slow(factor: number): void {
    this.castSpeed = Math.min(this.castSpeed, factor);
  }

  hudTheme() { return this.suspended ? AVATAR_THEME : this.theme; }

  status(): Readonly<AbilityStatus> { return this.shown; }

  reset(): void {
    this.castSpeed = this.grip = 1;
    this.stance = null;
    this.suspended = false;
    this.jet.spent = 0;
    this.show('air');
  }

  dispose(): void {}

  private show(element: Element): void {
    this.element = element;
    this.revision++;
    this.applied = false;
    this.shown.label = title(element);
    this.shown.icon = AVATAR_ICONS[element];
    this.shown.tint = this.theme.accent = ELEMENT_TINT[element];
    this.theme.key = `avatar-${element}`;
  }
}

export function selection(ctx: AbilityContext): ElementSelection {
  return ctx.module<ElementSelection>(ELEMENT_ID)!;
}
