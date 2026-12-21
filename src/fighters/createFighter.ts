// A definition → a running fighter. Knows nothing about particular fighters.
import { Vector3, type Object3D } from 'three';
import { computeAim, createAim } from '../combat/aim';
import { CombatLaunchState } from '../combat/CombatLaunchState';
import type { CombatIdentity, Combatant, Landing, Reel, Tethered } from '../combat/types';
import type { CombatWorld } from '../combat/CombatWorld';
import type { Projectiles } from '../combat/Projectiles';
import type { CombatTuning } from '../combat/tuning';
import type { TuningStore } from '../config/TuningStore';
import type { InputTuning } from '../config/sections/input';
import { KILL_HEIGHT } from '../core/constants';
import type { EventBus } from '../core/EventBus';
import type { GameEvents } from '../core/events';
import type { DebugDraw } from '../debug/DebugDraw';
import type { InputFrame } from '../input/actions';
import { IntentResolver } from '../movement/intents';
import { MovementMotor } from '../movement/MovementMotor';
import { AirRollState } from '../movement/states/AirRollState';
import { AirState } from '../movement/states/AirState';
import { GroundState } from '../movement/states/GroundState';
import { RollState } from '../movement/states/RollState';
import { SlideState } from '../movement/states/SlideState';
import {
  airSection, collisionSection, groundSection, rollSection, slideSection,
  type MovementTuningSet,
} from '../movement/tuning';
import { CharacterBody } from '../physics/CharacterBody';
import type { PhysicsWorld } from '../physics/PhysicsWorld';
import type { VfxTuning } from '../vfx/tuning';
import type { AnchorRegistry } from '../world/AnchorRegistry';
import { ActionGate } from './ActionGate';
import { ButtonClaims, IDLE_BUTTON } from './ButtonClaims';
import { resolveHint } from './controlHint';
import type {
  AbilityContext, AbilityModule, AbilitySlot, AbilityStatus, FighterDefinition, FighterUi, HintAction, LiveHudTheme,
} from './types';

export interface FighterServices {
  store: TuningStore;
  physics: PhysicsWorld;
  anchors: AnchorRegistry;
  events: EventBus<GameEvents>;
  debug: DebugDraw;
  input: InputTuning;
  combat: CombatWorld;
  combatTuning: CombatTuning;
  projectiles: Projectiles;
  vfx: VfxTuning;
}

export interface Spawn {
  position: Vector3;
  yaw: number;
}

export function registerMovementTuning(
  def: FighterDefinition,
  store: TuningStore,
  input: InputTuning,
): MovementTuningSet {
  const owner = def.id;
  const t = def.tuning ?? {};
  return {
    ground: store.register(groundSection, { owner, defaults: t.ground }),
    air: store.register(airSection, { owner, defaults: t.air }),
    slide: store.register(slideSection, { owner, defaults: t.slide }),
    roll: store.register(rollSection, { owner, defaults: t.roll }),
    collision: store.register(collisionSection, { owner, defaults: t.collision }),
    input,
  };
}

/** Registers the movement sections and builds the body and motor. */
export function createMotor(
  def: FighterDefinition,
  { store, physics, events, input }: Pick<FighterServices, 'store' | 'physics' | 'events' | 'input'>,
): MovementMotor {
  const tuning = registerMovementTuning(def, store, input);
  const body = new CharacterBody(physics, def.body, tuning.collision, true);
  const motor = new MovementMotor(body, tuning, events);
  motor.registerState(new GroundState());
  motor.registerState(new AirState());
  if (def.capabilities.slide) motor.registerState(new SlideState());
  if (def.capabilities.roll) motor.registerState(new RollState());
  if (def.capabilities.airRoll) motor.registerState(new AirRollState());
  return motor;
}

const _chest = new Vector3();

export class Fighter implements Combatant {
  readonly id: string;
  readonly teamId?: string;
  readonly weight = 100;
  tether: Tethered | null = null;
  reel: Reel | null = null;
  stick = false;
  bounce = false;
  hitstun = 0;
  private hitstop = 0;
  private stepDt = 0;
  private readonly locked: CombatLaunchState;
  readonly motor: MovementMotor;
  percent = 0;
  readonly intents = new IntentResolver();
  /** Slotted modules in listed order, then passives (no slot). */
  private readonly abilities: { slot: AbilitySlot | null; module: AbilityModule }[] = [];
  private readonly buttons = new ButtonClaims();
  private readonly relabelled: AbilityStatus = { label: '', cooldown: 0, active: false };
  /** Updated once per tick, before the abilities run. */
  readonly aim = createAim();
  readonly gate: ActionGate;
  private readonly context: AbilityContext;
  private readonly spawn: Spawn;

  constructor(
    readonly def: FighterDefinition,
    private readonly services: FighterServices,
    spawn: Spawn,
    identity: CombatIdentity = { id: def.id },
  ) {
    this.id = identity.id;
    this.teamId = identity.teamId;
    this.spawn = spawn;
    this.motor = createMotor(def, services);
    this.locked = new CombatLaunchState(this, services.combatTuning);
    this.motor.registerState(this.locked);
    this.gate = new ActionGate(def.actions, () => this.motor.stateId);
    this.context = {
      def,
      self: this,
      motor: this.motor,
      physics: services.physics,
      anchors: services.anchors,
      tuning: services.store,
      movement: this.motor.baseTuning,
      events: services.events,
      intents: this.intents,
      debug: services.debug,
      buttons: this.buttons,
      aim: this.aim,
      combat: services.combat,
      projectiles: services.projectiles,
      vfx: services.vfx,
      gate: this.gate,
      module: <T extends AbilityModule>(id: string) =>
        this.abilities.find((a) => a.module.id === id)?.module as T | undefined,
    };
    const add = (slot: AbilitySlot | null, create: () => AbilityModule) => {
      const module = create();
      module.init(this.context);
      this.abilities.push({ slot, module });
    };
    for (const [slot, create] of Object.entries(def.abilities)) add(slot as AbilitySlot, create);
    for (const create of def.passives ?? []) add(null, create);
    this.respawn(false);
  }

  get colliderHandle(): number { return this.motor.character.colliderHandle; }
  get position(): Vector3 { return this.motor.position; }
  get velocity(): Vector3 { return this.motor.velocity; }
  get displayName(): string { return this.def.displayName; }
  get radius(): number { return this.motor.body.radius; }
  get height(): number { return this.motor.character.height; }
  get facingYaw(): number { return this.motor.facingYaw; }

  get grounded(): boolean { return this.motor.snapshot.grounded; }

  launch(velocity: Vector3, hitstun: number, hitstop: number, _effect?: string, landing?: Landing): void {
    if (this.reel?.pinned) {
      this.hitstun = hitstun;
      this.hitstop = hitstop;
      return;
    }
    this.stick = landing === 'stick';
    this.bounce = landing === 'bounce';
    this.velocity.copy(velocity);
    this.hitstun = Math.max(hitstun, Math.abs(velocity.y) > 0 ? 1e-6 : 0);
    this.hitstop = hitstop;
    this.reel = null;
    this.motor.requestForcedState(this.locked.id);
    this.gate.cancelAll();
  }

  push(dv: Vector3): void {
    if (this.reel?.pinned) return;
    this.velocity.add(dv);
    this.reel = null;
    if (dv.y > 0 && this.motor.snapshot.grounded && this.hitstun === 0) {
      this.motor.requestForcedState('air', { launched: true });
    }
  }

  /** Scene objects the fighter's abilities draw into. */
  get visuals(): Object3D[] {
    return this.abilities.flatMap((a) => (a.module.visual ? [a.module.visual] : []));
  }

  hudTheme(): LiveHudTheme | undefined {
    const source = this.abilities.find(({ module }) => module.hudTheme);
    return source?.module.hudTheme?.();
  }

  get revealsCombatants(): boolean {
    return this.abilities.some(({ module }) => module.revealsCombatants?.());
  }

  revealFill(c: Combatant): boolean {
    return this.abilities.some(({ module }) => module.revealFill?.(c));
  }

  get abilityModules(): AbilityModule[] {
    return this.abilities.map((a) => a.module);
  }

  /** What the HUD shows for a slot; null while nothing fills it. Read it at once. */
  abilityStatus(slot: AbilitySlot): Readonly<AbilityStatus> | null {
    for (const { module } of this.abilities) {
      const taken = module.slotStatus?.(slot);
      if (taken) return taken;
    }
    const status = this.abilities.find((a) => a.slot === slot)?.module.status?.() ?? null;
    if (!status) return null;
    for (const { module } of this.abilities) {
      const label = module.slotLabel?.(slot);
      if (label) {
        this.relabelled.icon = this.relabelled.tint = this.relabelled.timer = this.relabelled.hold = this.relabelled.progress = undefined;
        return Object.assign(this.relabelled, status, { label });
      }
    }
    return status;
  }

  /** The line under the crosshair: the first module with one. */
  centreNote(): string | null {
    for (const { module } of this.abilities) {
      const note = module.centreNote?.();
      if (note) return note;
    }
    return null;
  }

  /** The HUD form: the first module with one, else null. */
  form(): string | null {
    for (const { module } of this.abilities) {
      const form = module.hudForm?.();
      if (form) return form;
    }
    return null;
  }

  /** The HUD's colours and decor for the current form. */
  get ui(): FighterUi {
    const form = this.form();
    return (form && this.def.forms?.[form]?.ui) || this.def.ui;
  }

  /** The camera's pull-back: the first module with an opinion wins; 1 otherwise. */
  cameraScale(): number {
    for (const { module } of this.abilities) {
      const scale = module.cameraScale?.();
      if (scale !== null && scale !== undefined) return scale;
    }
    return 1;
  }

  cameraShift(): Readonly<{ shoulder: number; up: number; centred?: boolean }> | null {
    for (const { module } of this.abilities) {
      const shift = module.cameraShift?.();
      if (shift) return shift;
    }
    return null;
  }

  jumpMeter(): number | null {
    for (const { module } of this.abilities) {
      const meter = module.jumpMeter?.();
      if (meter !== null && meter !== undefined) return meter;
    }
    return null;
  }

  abilityIcon(slot: AbilitySlot): string | null {
    return this.abilities.find((a) => a.slot === slot)?.module.icon ?? null;
  }

  private readonly pips: { left: number; total: number } = { left: 0, total: 0 };

  /**
   * The jump count to show on Space while a temporary profile changes it; null otherwise.
   * The ground jump counts if he is grounded, plus the air jumps left.
   */
  jumpPips(): Readonly<{ left: number; total: number }> | null {
    const now = this.motor.tuning.air.maxAirJumps;
    if (now === this.motor.baseTuning.air.maxAirJumps) return null;
    this.pips.total = 1 + now;
    this.pips.left = (this.motor.snapshot.grounded ? 1 : 0) + this.motor.airJumpsLeft;
    return this.pips;
  }

  /** What Shift or Ctrl does right now. */
  controlHint(action: HintAction): string {
    const state = this.motor.state(this.motor.snapshot.stateId);
    return resolveHint(action, this.abilities.map((a) => a.module), state?.hints);
  }

  /** Clears `out`, then adds up to 3 status chips, in module order. */
  statusTags(out: string[]): void {
    out.length = 0;
    const effects = this.services.combat.effectsFor(this.id);
    if (effects.root) out.push('ROOTED');
    if (effects.burn) out.push('BURNING');
    if (effects.slow) out.push('SLOWED');
    for (const { module } of this.abilities) {
      const tag = module.statusTag?.();
      if (tag && out.length < 3) out.push(tag);
    }
  }

  fixedUpdate(frame: InputFrame, dt: number): void {
    this.intents.update(frame, this.motor.simTime, this.services.input.tapThreshold);
    const locked = this.hitstun > 0 || this.hitstop > 0 || this.reel !== null;
    const effects = this.services.combat.effectsFor(this.id);
    const rooted = effects.root > 0;
    this.motor.moveSpeedScale = Math.max(0, (1 + effects.speed) * (1 - effects.slow));
    if (locked || rooted) this.intents.clear();
    if (rooted) {
      this.intents.wishMag = 0;
      this.intents.slideHeld = this.intents.sprintHeld = this.intents.sprintConfirmed = false;
    }
    if (this.hitstop > 0) {
      this.hitstop = Math.max(0, this.hitstop - dt);
      for (const { slot, module } of this.abilities) {
        if (slot && module.inputWhileControlled) module.fixedUpdate(this.context, frame.button(`ability.${slot}`), dt);
      }
      return;
    }
    if (this.reel) this.motor.requestForcedState(this.locked.id);
    if (!this.def.capabilities.sprint) this.intents.sprintHeld = this.intents.sprintConfirmed = false;
    _chest.copy(this.motor.position).y +=
      this.def.body.tetherOrigin * (this.motor.body.standingHeight / this.def.body.standingHeight);
    computeAim(
      frame.cameraPosition, this.intents.cameraForward, _chest,
      this.services.combatTuning.aimRange, this.id,
      this.services.physics, this.services.combat, this.aim,
    );
    this.buttons.begin(locked || rooted ? null : frame);
    for (const { slot, module } of this.abilities) {
      const input = slot && module.inputWhileControlled ? frame.button(`ability.${slot}`)
        : slot ? this.buttons.get(slot) : IDLE_BUTTON;
      module.fixedUpdate(this.context, input, dt);
    }
    this.stepDt = dt;
    this.motor.tick(this.intents, dt, this.tether ? this.constrainTether : undefined, rooted);
    if (this.motor.position.y < KILL_HEIGHT) this.respawn();
  }

  private readonly constrainTether = (): void => {
    const tether = this.tether;
    if (!tether) return;
    _chest.copy(this.position).y += this.height / 2;
    _chest.sub(tether.point);
    const distance = _chest.length();
    this.velocity.multiplyScalar(Math.exp(-tether.holdDrag * this.stepDt));
    if (distance <= tether.length) return;
    _chest.divideScalar(distance);
    const outward = this.velocity.dot(_chest);
    if (outward > 0) this.velocity.addScaledVector(_chest, -outward);
    this.motor.character.move(_chest.multiplyScalar(tether.length - distance), false, false);
  };

  respawn(emit = true): void {
    this.tether = this.reel = null;
    this.stick = this.bounce = false;
    this.hitstun = this.hitstop = 0;
    this.percent = 0;
    this.intents.clear();
    this.buttons.clear();
    for (const { module } of this.abilities) module.reset?.();
    this.gate.clear();
    this.motor.reset(this.spawn.position, this.spawn.yaw);
    if (emit) {
      this.services.projectiles.clearOwner(this.id);
      this.services.events.emit('combat:reset', { target: this.id });
    }
  }

  dispose(): void {
    if (this.services.combat.get(this.id) === this) this.services.projectiles.clearOwner(this.id);
    this.services.combat.remove(this);
    for (const { module } of this.abilities) module.dispose();
    this.motor.character.dispose();
  }
}
