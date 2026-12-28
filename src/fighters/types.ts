// Fighters are composition (docs/architecture.md §4).
import type { Object3D, Quaternion, Vector3 } from 'three';
import type { CombatWorld } from '../combat/CombatWorld';
import type { Projectile, Projectiles } from '../combat/Projectiles';
import type { AimResult, Combatant } from '../combat/types';
import type { SectionDef, SectionValues } from '../config/params';
import type { VfxTuning } from '../vfx/tuning';
import type { TuningStore } from '../config/TuningStore';
import type { EventBus } from '../core/EventBus';
import type { GameEvents } from '../core/events';
import type { DebugDraw } from '../debug/DebugDraw';
import type { ButtonState } from '../input/actions';
import type { MovementIntents } from '../movement/intents';
import type {
  airSection, collisionSection, groundSection, MovementTuningSet, rollSection, slideSection,
} from '../movement/tuning';
import type { HintAction, MotorApi, MotorSnapshot } from '../movement/types';
import type { PhysicsWorld } from '../physics/PhysicsWorld';
import type { BodyDimensions } from '../physics/CharacterBody';
import type { AnchorRegistry } from '../world/AnchorRegistry';
import type { ActionGate, ActionTable } from './ActionGate';

export type { HintAction };

export type AbilitySlot =
  | 'primary' | 'secondary' | 'tertiary' // LMB, RMB, MMB
  | 'q' | 'e'
  | 'd1' | 'd2' | 'd3' | 'd4' | 'd5' | 'd6' | 'd7' | 'd8' | 'd9' | 'd0';

/** The ability buttons, after earlier modules have had their say. */
export interface AbilityButtons {
  get(slot: AbilitySlot): Readonly<ButtonState>;
  /** Hides this press from later modules until it is released. */
  claim(slot: AbilitySlot): void;
  /** The button as it really is, claimed or not. */
  raw(slot: AbilitySlot): Readonly<ButtonState>;
}

/** What the ability tray and mouse show. */
export interface AbilityStatus {
  label: string;
  /** Share of the cooldown still to run, 0..1. */
  cooldown: number;
  active: boolean;
  /** Replaces the module's static icon while set (e.g. flask ↔ wine glass). */
  icon?: string;
  /** A colour for this slot's icon, caption and held glow. */
  tint?: string;
  /** Seconds left in an effect that is running; shown as digits and a draining ring. */
  timer?: number;
  /** The key must be held (a channel). */
  hold?: boolean;
  /** Optional normalized charge or reserve shown beside a mouse action. */
  progress?: number;
  /** A small second icon in the tray slot: what comes next. */
  sub?: string;
  /** Now is the moment to press it: the tile flashes. */
  urgent?: boolean;
}

export interface TuningOverrides {
  ground?: Partial<SectionValues<typeof groundSection>>;
  air?: Partial<SectionValues<typeof airSection>>;
  slide?: Partial<SectionValues<typeof slideSection>>;
  roll?: Partial<SectionValues<typeof rollSection>>;
  collision?: Partial<SectionValues<typeof collisionSection>>;
}

/** How the HUD shows a combatant: its colours, portrait framing and decor (docs/gui.md §3). */
export interface LiveHudTheme {
  readonly key: string;
  readonly accent: string;
}

export interface FighterUi {
  /** Main colour, also the portrait's rim light. */
  accent: string;
  /** Fine secondary lines. */
  accent2: string;
  /** Frame a group at a constant height even when the controlled body changes. */
  selectionHeight?: number;
  portrait: { height: number; distance: number; background?: string; customPose?: boolean };
  /** Null: plain panels. */
  decor: HudDecor | null;
}

export interface PortraitSubject {
  readonly root: Object3D;
  dispose(): void;
}

/** Inline SVG markup for the HUD's decor slots, strokes only; ui/decor.ts sets the viewBoxes. */
export interface HudDecor {
  /** Draw the decor large and over the panels, so nothing hides it. */
  bold?: boolean;
  /** A screen-corner web, drawn for the top-left corner. */
  corner: string;
  /** A strip along a panel's top edge, stretched to its width. */
  edge: string;
  /** A small decal where lines meet. */
  node: string;
  /** A web for the top-left corner of a panel or key. */
  panel: string;
  /** Laid over a card's portrait frame. */
  portraitFrame: string;
  /** The damage meter's right tip; mirrored for the left. */
  meterCap: string;
}

/** A second look for the HUD while a module says the fighter is in that form (docs/gui.md). */
export interface FighterForm {
  ui: FighterUi;
  createPortraitSubject(height: number): PortraitSubject;
}

export interface FighterDefinition {
  id: string;
  displayName: string;
  tier?: string;
  ui: FighterUi;
  /** HUD looks for forms the fighter can take, by the name a module's `form()` returns. */
  forms?: Readonly<Record<string, FighterForm>>;
  body: BodyDimensions & { tetherOrigin: number };
  capabilities: { sprint: boolean; slide: boolean; roll: boolean; airRoll: boolean };
  tuning?: TuningOverrides;
  /** Run in listed order: modules that claim another slot's press go first. */
  abilities: Partial<Record<AbilitySlot, () => AbilityModule>>;
  /** No button; run after the slotted modules. */
  passives?: (() => AbilityModule)[];
  /** The action gate's table: which moves block which (docs/characters/j-christ.md §3). */
  actions?: ActionTable;
  createPortraitSubject(height: number): PortraitSubject;
  createPresenter(ctx: PresenterContext): CharacterPresenter;
  /** Sections normally registered by abilities, also needed by a remote presenter. */
  remotePresenterSections?: readonly SectionDef[];
  createRemoteEffects?(ctx: PresenterContext, vfx: VfxTuning): RemoteAbilityEffects;
}

export interface PresenterContext {
  readonly def: FighterDefinition;
  readonly events: EventBus<GameEvents>;
  readonly tuning: MovementTuningSet;
  /** For the presenter's own sections. */
  readonly store: TuningStore;
}

export interface CharacterPresenter {
  readonly root: Object3D;
  update(snap: MotorSnapshot, frameDt: number, selectionBlend?: number): void;
  setRemoteForm?(form: string | null): void;
  /** World position of an attachment point. */
  getSocket(name: 'handL' | 'handR' | 'chest' | 'back', out: Vector3): Vector3;
  /** Position and orientation of an attachment point, for props. False if it has no frame. */
  getSocketFrame?(
    name: 'handL' | 'handR' | 'chest' | 'back', pos: Vector3, quat: Quaternion,
  ): boolean;
  /** Holds the line arm toward a point an ability is tied to; null lets go. */
  reachFor?(point: Vector3 | null): void;
  dispose(): void;
}

export interface RemoteAbilityEffects {
  readonly root: Object3D;
  update(ctx: PresentContext, dt: number): void;
  projectile?(id: string, shot: Projectile): void;
  dispose(): void;
}

export interface AbilityContext {
  readonly self: Combatant;
  readonly def: FighterDefinition;
  readonly motor: MotorApi;
  readonly physics: PhysicsWorld;
  readonly anchors: AnchorRegistry;
  readonly tuning: TuningStore;
  /** The fighter's own movement values, never a temporary profile. */
  readonly movement: MovementTuningSet;
  readonly events: EventBus<GameEvents>;
  readonly intents: Readonly<MovementIntents>;
  readonly debug: DebugDraw;
  readonly buttons: AbilityButtons;
  /** This tick's crosshair ray and what it rests on. */
  readonly aim: Readonly<AimResult>;
  readonly combat: CombatWorld;
  readonly projectiles: Projectiles;
  /** Live effect values, for abilities that draw their own. */
  readonly vfx: VfxTuning;
  readonly gate: ActionGate;
  /** A sibling module. Read it at use time, never cache it at init. */
  module<T extends AbilityModule>(id: string): T | undefined;
}

export interface PresentContext {
  readonly snapshot: MotorSnapshot;
  /** Where this frame falls between the last two ticks, 0..1, for interpolating sim state. */
  readonly alpha: number;
  readonly presenter: CharacterPresenter;
}

export interface AbilityModule {
  readonly id: string;
  /** This slot can see its own input during hitstop, hitstun or root. */
  readonly inputWhileControlled?: boolean;
  /** Added to the scene, if the ability draws anything. */
  readonly visual?: Object3D;
  /** Register tuning sections and movement states. */
  init(ctx: AbilityContext): void;
  fixedUpdate(ctx: AbilityContext, button: Readonly<ButtonState>, dt: number): void;
  present?(ctx: PresentContext, frameDt: number): void;
  /** Respawn: undo transformations, props and profiles. Cooldowns keep running. */
  reset?(): void;
  hudLine?(): string;
  status?(): Readonly<AbilityStatus>;
  /** Inline SVG shapes in a 24×24 box, for the ability tray. */
  readonly icon?: string;
  /** Renames another slot while this module takes its button. */
  slotLabel?(slot: AbilitySlot): string | null;
  /** A short line under the crosshair (a countdown, a charge). */
  centreNote?(): string | null;
  /** A slot's whole status while this module takes it over (checked before `slotLabel`). */
  slotStatus?(slot: AbilitySlot): Readonly<AbilityStatus> | null;
  /** A pull-back for the camera, as a multiple of its distances; null for no opinion. */
  cameraScale?(): number | null;
  /** Moves the view over the shoulder and up; null leaves it. */
  cameraShift?(): Readonly<{ shoulder: number; up: number; centred?: boolean }> | null;
  /** A 0..1 reserve drawn under the Space key; null for none. */
  jumpMeter?(): number | null;
  /** The HUD form this fighter is in right now (a key of `def.forms`), or null for the usual one. */
  hudForm?(): string | null;
  /** Overrides a key's caption while the module changes its job. */
  hint?(action: HintAction): string | null;
  revealsCombatants?(): boolean;
  /** Whether this one is drawn filled as well as outlined. */
  revealFill?(c: Combatant): boolean;
  hudTheme?(): LiveHudTheme;
  /** A card status chip while something lasts. */
  statusTag?(): string | null;
  dispose(): void;
}
