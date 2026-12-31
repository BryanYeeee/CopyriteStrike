# Architecture

## 1. Stack decisions

| Choice | Why | Tradeoff / alternative considered |
|---|---|---|
| TypeScript strict + Vite | Fast HMR, zero-config TS, native ESM | n/a |
| three.js `WebGLRenderer` | Lean, mature, the best-known API (fewer implementation mistakes), runs on any iGPU | `WebGPURenderer` is the future. All render code is isolated in `render/`, so switching later stays local. Babylon.js has more built in (Havok, GUI) but is heavier, and we'd fight its conventions |
| `@dimforge/rapier3d-compat` | Fast WASM collision, scene queries, and a built-in kinematic character controller (collide-and-slide, autostep, snap-to-ground). `-compat` inlines the WASM, so no Vite plugin is needed | Adds ~1.5 MB to the bundle. Jolt has a stronger character controller but a heavier, more complex API. cannon-es has no KCC and is slower |
| Custom DOM tuning panel | Needs per-param reset, modified markers, schema-driven sections, presets and export, all awkward in lil-gui or Tweakpane | About 300 lines we own |
| Vitest | Movement math and the tuning store are testable headless. Rapier-compat also runs in Node, which allows a few simulation tests | Dev-only dependency |

Not used: React or any UI framework, ECS libraries, post-processing stacks, asset loaders. Phase 1 has no asset files: all geometry and textures are generated in code.

## 2. Frame anatomy

```
requestAnimationFrame(now)
 ├─ frameDt = min(now − last, 0.25 s)
 ├─ input.beginFrame()                       // gather mouse delta
 ├─ camera.applyLook(mouseDelta)             // look runs at render rate → lowest latency
 ├─ acc += frameDt × timeScale               // skipped while paused
 ├─ while acc ≥ DT and steps < MAX_STEPS:    // DT = 1 / SIM_HZ
 │     fixedUpdate(DT); acc −= DT
 │   (MAX_STEPS hit → acc = 0, telemetry counts a "dropped time" event)
 ├─ alpha = acc / DT
 └─ render(alpha, frameDt)

fixedUpdate(dt)
 ├─ frame = input.sampleTick(camera.yaw, camera.pitch)   // InputFrame
 ├─ fighter.fixedUpdate(frame, dt)
 │     ├─ intents.update(frame, simTime)     // wishDir, sprint/dodge tap-hold, action buffer
 │     ├─ ability.fixedUpdate(...)           // each slotted ability; may motor.requestState()
 │     └─ motor.tick(intents, dt)            // movement-system.md §2
 ├─ physics.step()                           // applies kinematic translation, refreshes queries
 └─ telemetry.sample(motor.snapshot)

render(alpha, frameDt)
 ├─ snap = fighter.motor.interpolate(alpha)
 ├─ fighter.presenter.update(snap, frameDt); ability.present?(...)
 ├─ camera.update(snap, frameDt)             // follow, collision, speed FOV
 ├─ lighting.follow(snap.position)           // shadow frustum
 ├─ debugDraw.flush(); hud.update()          // HUD text ≈10 Hz
 └─ renderer.render(scene, camera)
```

`core/constants.ts`: `SIM_HZ = 60`, `MAX_STEPS = 5`. 60 Hz matches fighting-game frame data and halves the cost of any future rollback netcode. Interpolation adds at most one tick (16.7 ms) of visual delay. If that ever feels laggy, raise `SIM_HZ` to 120: everything is expressed in seconds, so nothing else changes.

- Input edges latch until a tick consumes them, so a press and release between two ticks is never lost, and an edge reaches exactly one tick even when a frame runs several.
- Pause, single-step and time scale (debug tools) act only on the accumulator. `DT` never changes.
- The motor's `position` is authoritative. The Rapier body mirrors it through `setNextKinematicTranslation`, and `physics.step()` runs once per tick after every motor has moved.

## 3. Module responsibilities

**core/**
- `Game.ts`: the composition root. It builds services in this order: TuningStore → Renderer/scene → PhysicsWorld → level → InputManager → CombatWorld + Projectiles → Fighter (from the saved character selection) → training dummy → Camera → game HUD → debug tools → GameLoop. It is the only module that knows about everything.
- `GameLoop.ts`: accumulator, `MAX_STEPS`, alpha, timeScale, pause, stepOnce, fpsCap (debug render throttle).
- `EventBus.ts` + `events.ts`: typed synchronous pub/sub (§6).
- `constants.ts`: `SIM_HZ`, `MAX_STEPS`, storage keys. `math.ts`: `damp` (exponential smoothing), `moveToward`, angle wrap/shortest-arc helpers, the scratch-vector pattern.

**config/**: param helpers, `TuningStore`, presets, and the common sections (`camera`, `input`, `graphics`, `debug`). See `tuning-and-debug.md`.

**input/**: see `input-and-controls.md`.

**physics/**
- `PhysicsWorld.ts` owns the `RAPIER.World` with gravity 0 (the motor applies its own gravity). It handles static collider creation, `step()`, and the query helpers `raycast`, `castSphere`, `castCapsule` and `overlapsCapsule`, which return plain objects, never Rapier types.
- `collisionGroups.ts`: `WORLD` (level solids), `CHARACTER`, `CAMERA_IGNORE` (thin props the camera passes through, such as lamp posts), `CREATURE` (a giant's body, laid by `SolidTube`: stops characters, shots, aim and the camera through `FOOTING`, but not the `SOLIDS` sight lines to its own parts).
- `CharacterBody.ts` combines a kinematic-position body, a capsule collider and a `KinematicCharacterController`. Its API: `move(desired, {snap, autostep}) → MoveResult {applied: Vector3, collisions: {normal, point}[]}`, `setProfile('standing' | 'low')`, `canStand(): boolean`, `probeGround(): GroundHit`, `teleport(pos)`. The origin is at the feet: the collider is offset up by half its height, so swapping profiles keeps the feet fixed.
- KCC setup: offset (skin) 0.02 m, up +Y, max climb angle and autostep from the `collision` section, autostep min width 0.2 m, no impulses to dynamic bodies. Snap-to-ground and autostep are enabled per state (see `movement-system.md` §5).

**movement/**: `MovementMotor.ts` (pipeline, state registry, requests, snapshot + interpolation), `types.ts`, `locomotion.ts` (pure math, unit-tested), `intents.ts`, `tuning.ts` (movement section schemas + base defaults), `states/{Ground,Air,Slide,Roll,AirRoll}State.ts`. See `movement-system.md`.

**fighters/**
- `types.ts`: `FighterDefinition`, `AbilityModule`, `AbilitySlot`, `CharacterPresenter`, contexts.
- `registry.ts`: `{ spidass }`. This is the only shared file that names a fighter.
- `createFighter.ts` builds a `Fighter` (motor, abilities, presenter, tuning registration) from a definition.
- `spidass/`: `definition.ts`, `SpidassPresenter.ts`, `hands.ts`, and one folder per move group: `webSwing/` (swing, zip, enemy tether, kick), `wallCrawl/`, `webShooter/`, `electricWeb/`, `concussiveBlast/`, `spiderDrone/`, `webBomb/`. See `spidass-kit.md`.

**world/**
- `levels/urbanSandbox.ts`: data only (solids, road markings, prop placements, anchor-generation rules, spawn).
- `buildLevel.ts`: level description → meshes merged per material + static colliders + anchors.
- `AnchorRegistry.ts`: anchor storage plus pure `selectAnchor()` scoring, so any future grapple or tether ability can reuse it.

**render/**: `Renderer.ts` (WebGLRenderer, resize, pixel ratio), `Lighting.ts` (sun, hemisphere, shadow follow), `Sky.ts`, `materials.ts` (shared materials, procedural canvas textures), `PerformanceGovernor.ts`. See `visual-direction.md`.

**camera/**: `ThirdPersonCamera.ts`. Spec in `movement-system.md` §11.

**presentation/**: `ProceduralRig.ts` (a jointed rig built from primitives, with pose blending, reusable by any placeholder fighter) and `poses.ts` (idle, run cycle, sprint, …).

**debug/**: `DebugDraw.ts`, `Telemetry.ts`, `Hud.ts`, `SpeedGraph.ts`, `panel/`. See `tuning-and-debug.md`.

**combat/** (hits, knockback, projectiles, aim, training dummy), **vfx/** (combat effects) and **ui/** (game HUD): see `combat.md`.

## 4. Fighter composition

Shapes below are contracts, not final code.

```ts
export type AbilitySlot =
  | 'primary' | 'secondary' | 'tertiary'          // LMB, RMB, MMB
  | 'q' | 'e'
  | 'd1' | 'd2' | 'd3' | 'd4' | 'd5' | 'd6' | 'd7' | 'd8' | 'd9' | 'd0';

export interface FighterDefinition {
  id: string;                           // 'spidass'; also the tuning namespace
  displayName: string;
  body: { radius: number; standingHeight: number; lowHeight: number; tetherOrigin: number };
  capabilities: { sprint: boolean; slide: boolean; roll: boolean; airRoll: boolean };  // which core states register
  tuning?: TuningOverrides;             // per-section default overrides: { ground: { sprintSpeed: 16 } }
  abilities: Partial<Record<AbilitySlot, () => AbilityModule>>;   // run in listed order: modules that claim another slot's press go first
  passives?: (() => AbilityModule)[];   // no button; run after the slotted modules
  actions?: { rules: ActionRules; busy: string[]; busyExempt?: string[] };   // the action gate's table (characters/j-christ.md §3)
  ui: FighterUi;                        // HUD colours, portrait framing and decor (gui.md §3)
  createPortraitSubject(height: number): PortraitSubject; // static rig for character select
  createPresenter(ctx: PresenterContext): CharacterPresenter;
}

export interface AbilityModule {
  readonly id: string;                  // 'spidass.webSwing'
  init(ctx: AbilityContext): void;      // register tuning section(s), movement states, visuals
  fixedUpdate(ctx: AbilityContext, button: ButtonState, dt: number): void;  // sim
  present?(ctx: PresentContext, frameDt: number): void;                     // visuals only
  status?(): Readonly<AbilityStatus>;   // { label, cooldown 0..1 remaining, active, icon?, tint?, timer?, hold? } for the HUD (gui.md §18)
  icon?: string;                        // inline SVG for the HUD tile (gui.md §14)
  hint?(action: HintAction): string | null;   // what Shift or Ctrl does while this module changes it (gui.md §12)
  statusTag?(): string | null;          // a status chip on the fighter's card while something lasts (gui.md §6)
  reset?(): void;                       // on respawn: undo transformations, props and profiles
  dispose(): void;
}

export interface AbilityContext {
  readonly def: FighterDefinition;
  readonly motor: MotorApi;
  readonly physics: PhysicsQueries;
  readonly anchors: AnchorRegistry;
  readonly tuning: TuningStore;
  readonly events: EventBus;
  readonly intents: Readonly<MovementIntents>;   // wishDir, camera forward, …
  readonly debug: DebugDraw;
  readonly buttons: AbilityButtons;     // get(slot); claim(slot) hides that press from later modules until it's released
  readonly aim: Readonly<AimResult>;    // this tick's crosshair ray and hit (combat.md §6)
  readonly combat: CombatWorld;
  readonly projectiles: Projectiles;
  readonly gate: ActionGate;            // allows(action), begin(action, onCancel?), end(action)
  module<T extends AbilityModule>(id: string): T | undefined;   // a sibling module, read at use time
}

export interface MotorApi {
  readonly snapshot: Readonly<MotorSnapshot>;
  registerState(state: MovementState): void;
  requestState(id: string, payload?: unknown): void;   // resolved at the start of this tick's motor.tick
  addVelocity(dv: Vector3): void;
  teleport(position: Vector3, keepVelocity?: boolean): void;
  useTuning(set: MovementTuningSet | null, opts?: { refill?: boolean }): void;   // a temporary movement profile; null = the fighter's own
}

export interface CharacterPresenter {
  readonly root: Object3D;
  update(snap: MotorSnapshot, frameDt: number): void;
  getSocket(name: 'handL' | 'handR' | 'chest' | 'back', out: Vector3): Vector3;   // world position
  getSocketFrame?(name: 'handL' | 'handR' | 'chest' | 'back', pos: Vector3, quat: Quaternion): boolean;   // for props
  dispose(): void;
}
```

`createFighter(def, services)`:
1. Registers the movement sections (`ground`, `air`, `slide`, `roll`, `collision`) under `def.id`, applying `def.tuning` as default overrides, and gets the live values objects back.
2. Creates `CharacterBody` from `def.body` and `MovementMotor`, registering `ground` and `air` always, and `slide`, `roll` and `airRoll` when their capabilities are on.
3. For each slot → factory: creates the module and calls `init(ctx)`, which registers its tuning section and states. Then the same for each passive.
4. Creates the presenter and adds `presenter.root` to the scene.

At runtime, `Fighter.fixedUpdate(frame)`: intents → aim (`combat.md` §6) → `ability.fixedUpdate(ctx, button)` for each slotted ability in listed order, then each passive with an idle button → `motor.tick`. A Fighter consumes an `InputFrame` and doesn't care where it came from (keyboard now; AI, replay or network later).

Spidass, as data:

```ts
export const spidass: FighterDefinition = {
  id: 'spidass',
  displayName: 'Spidass',
  body: { radius: 0.4, standingHeight: 2.05, lowHeight: 1.0, tetherOrigin: 1.55 },
  capabilities: { sprint: true, slide: true, roll: true, airRoll: true },
  tuning: { /* baked values */ },
  abilities: {                                   // order matters: see spidass-kit.md §1
    secondary: () => new WebSwingAbility(),      // swing, zip, enemy tether, kick
    primary: () => new WebShooterAbility(),
    d1: () => new ElectricWebAbility(), d2: () => new ConcussiveBlastAbility(),
    d3: () => new SpiderDroneAbility(), d4: () => new WebBombAbility(),
  },
  passives: [() => new WallCrawlAbility()],
  createPresenter: (ctx) => new SpidassPresenter(ctx),
};
```

### How other fighters fit (don't build these yet)
| Mechanic | Implementation path |
|---|---|
| Flight | An ability registers an `x.fly` state with its own gravity (0) and 3D wish direction from camera pitch (exposed by intents). It exits on release or landing |
| Teleport | An ability validates a target with raycasts, then `motor.teleport()` and an event. Optionally a brief `x.blink` state |
| Grappling hook | An ability reuses `AnchorRegistry` or raycasts, and registers an `x.grapple` pull state. When a second rope user appears, promote the rope math from `spidass/webSwing` to `movement/` |
| Unusual gravity | Fighter tuning overrides the gravity values, and states may scale gravity. Gravity in a direction other than −Y would need up-vector support in the motor, which is deliberately not built |
| Wall run / climb | As Spidass's `wallCrawl` does (`spidass-kit.md` §3): a passive ability plus a state that reads `ctx.wall` |

Rule of thumb: shared code gains a feature only when a second fighter needs it. Until then it lives in the fighter's folder. J Christ is the second fighter: `characters/j-christ.md` §2 lists what he moves into shared code.

## 5. Movement extension contract (summary)
States are the motor's only extension mechanism. Each state declares its capsule profile, whether it snaps to ground, its collision-response mode and its presentation pose, and it owns its own transitions. Abilities never mutate motor internals directly: they request a state, add velocity, teleport, or swap in a temporary movement profile (`useTuning`, built with `overlayTuning`). Full contract: `movement-system.md` §3.

## 6. Events (`core/events.ts`)
Synchronous, typed. Simulation emits during a tick. Presentation listeners only record what happened (for example, start a landing-squash timer) and never touch sim state.

| Event | Payload |
|---|---|
| `movement:stateChanged` | `{ from, to }` |
| `movement:jumped` | `{ kind: 'ground' \| 'coyote' \| 'slide' \| 'buffered' \| 'wall' \| 'zip' }` |
| `movement:airJumped` | `{ flip: 'front' \| 'back' \| 'left' \| 'right', dir: { x, z } }` |
| `movement:airRolled` | `{ dir: { x, z } }` |
| `movement:landed` | `{ impactSpeed }` |
| `movement:slideStarted` / `movement:slideEnded` | `{ speed }` |
| `movement:rollStarted` / `movement:rollEnded` | `{ dir }` |
| `ability:attached` / `ability:released` | `{ ability, anchorId?, targetId?, speed }` |
| `ability:used` | `{ ability, variant?, hand?: 'L' \| 'R', x?, y?, z? }`, for presenter one-shots and VFX |
| `combat:hit` | `{ source, target, ability, damage, percent, launchSpeed, x, y, z }` |
| `combat:impact` | `{ kind, x, y, z, nx, ny, nz }`: a projectile hit the world |
| `combat:explosion` | `{ x, y, z, radius }` |
| `combat:reset` | `{ target }` |
| `tuning:changed` | `{ section, key, value }` |
| `debug:respawn`, `debug:togglePanel`, `debug:toggleHud`, `debug:toggleDraw` | none |
| `ui:characterWheelToggle`, `ui:characterWheelPrevious`, `ui:characterWheelNext`, `ui:characterWheelConfirm` | none |
| `training:resetDummy` | none (P key) |

## 7. Future-proofing (interfaces exist; features don't)
- **AI, replays, netcode:** Fighters consume an `InputFrame` from any source. The sim is fixed-step with no wall-clock time or randomness, so replays and rollback stay possible. Rapier offers a deterministic build if needed.
- **Combat:** built in phase 2 (`combat.md`). Players can't be hit yet. To make them hittable, a Fighter would implement `Combatant` and gain a shared `launched` movement state that reuses `knockback.ts`.
- **Animation:** replace `ProceduralRig` with a skinned glTF + `AnimationMixer` behind the same `CharacterPresenter` interface. The sim doesn't change.
- **Several fighters in one scene:** `Game` would hold `fighters[]`. Everything above is already per instance, with no singletons apart from services.
