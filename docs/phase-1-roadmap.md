# Phase 1 roadmap: movement foundation

**Prompt pattern:** "Implement T<n> from docs/phase-1-roadmap.md." (or "T<n>–T<m>"). Do the tasks in order. When a task's *Done when* holds, tick its box. Add one line under the task only if something deviates from the docs.

**Ordering logic:**
- Tuning infrastructure comes before any movement, so every movement task is tuned live.
- Movement and its tests come before presentation and atmosphere.
- A feel checkpoint (T13) gates the visual work.

---

### [x] T1 — Project scaffold
**Read:** CLAUDE.md only.
**Scope:**
- `git init`, `.gitignore` (node_modules, dist).
- package.json scripts: `dev`, `build`, `check` (`tsc --noEmit && vitest run`), `test`.
- Vite + TS (`strict`, `noUnusedLocals`, `noUnusedParameters`, `moduleResolution: "bundler"`, target ES2022).
- Deps: `three`, `@types/three`, `@dimforge/rapier3d-compat`. Dev deps: `vite`, `typescript`, `vitest`.
- `index.html` with a full-viewport canvas, a `#ui` overlay root and base CSS.
- `src/main.ts`: `await RAPIER.init()`, then render a lit cube.

**Done when:** `npm run dev` shows the cube, and `npm run check` and `npm run build` pass.

### [x] T2 — Core loop, events, TuningStore
**Read:** architecture.md §2–3, tuning-and-debug.md §1–3.
**Scope:**
- core: `constants.ts`, `math.ts`, `EventBus.ts` + `events.ts`, `GameLoop.ts` (accumulator, MAX_STEPS, alpha, timeScale, pause, stepOnce, fpsCap), and a `Game.ts` skeleton.
- config: `params.ts`, `TuningStore.ts` (full API), `presets.ts`.
- Common section schemas in `config/sections/` (`camera`, `input`, `graphics`, `debug`) with the documented defaults. Their consumers come later.

**Tests:** clamping; int rounding; NaN rejection; persistence round-trip (mock localStorage); reset restores the *effective* default; fighter default overrides; unknown stored keys ignored; schema invariants for every schema; preset multipliers.
**Done when:** the tests pass, and the cube rotates through the fixed-step loop (interpolated) at a speed read live from a temporary `debug.testSpin` param, which T5 removes.

### [x] T3 — Input system
**Read:** input-and-controls.md.
**Scope:**
- input: `actions.ts`, `bindings.ts`, `InputManager.ts` (latched edges, heldTime, mouse delta, pointer lock with `unadjustedMovement` + fallback, swallowing the lock click, blur reset, default suppression, panel/text-field isolation hook, beforeunload guard), `ActionBuffer.ts`, `TapHoldResolver.ts`.
- A "Click to play" overlay with a Fullscreen + keyboard-lock button and a one-time Sticky Keys note.
- F1–F4 dispatch `debug:*` events.

**Tests:** TapHoldResolver (a tap gives a dodge on release; a hold sprints from the first tick; threshold edges); ActionBuffer (window, single consumption); edge latching across 0, 1 and 3 ticks per frame.
**Done when:** the tests pass; a temporary on-screen line shows live action states; no context menu; Space doesn't scroll; Alt-Tab leaves no stuck keys; Ctrl+W asks before leaving.
*Note: keys are ignored only while a text or number field or a select has focus (not sliders or checkboxes). Real pointer lock, Alt-Tab and Ctrl+W still need a check in a desktop browser.*

### [x] T4 — Tuning panel and HUD shell
**Read:** tuning-and-debug.md.
**Scope:**
- debug: `panel/TuningPanel.ts` + `panel.css` (everything in §5: rows, ↺, modified markers, section reset, presets, Reset all, Copy/Import JSON, persisted collapse state), toggled by F1.
- `Hud.ts` (FPS, frame ms, ticks/frame, dropped steps) on F2.
- Debug section buttons: Pause, Step, Respawn (stub event).
- `?debug=1` opens both.

**Done when:**
- A slider changes behavior the same frame.
- Values survive a reload, and ↺ / Reset all restore defaults.
- Typing in a number field triggers no hotkeys or movement.
- Hiding the panel keeps values.
- The HUD updates at 10 Hz with no per-frame DOM writes.

### [x] T5 — Renderer, lighting, sky, fog
**Read:** visual-direction.md §2–6, §12.
**Scope:** `render/Renderer.ts`, `atmosphere.ts`, `Lighting.ts` (sun + hemisphere + shadows; static shadow target for now), `Sky.ts`, `FogExp2`, the `graphics` section wired live (the quality tiers bundle comes in T16). A temporary OrbitControls camera (from `three/addons`, not a new dependency), removed in T7.
**Done when:** the sunset mood reads on a test ground with a few boxes; the sun sliders move light, sky and fog together; shadow map size rebuilds live; 60 FPS.

### [x] T6 — Physics world and urban sandbox
**Read:** visual-direction.md §7–8, architecture.md §3 (physics, world).
**Scope:**
- `physics/PhysicsWorld.ts` + `collisionGroups.ts`.
- `world/levels/urbanSandbox.ts` (data), `world/buildLevel.ts` (merged meshes + colliders + anchors), `world/AnchorRegistry.ts` (storage only).
- Roads, sidewalks, markings, the 5 towers, lamp posts, lab, boundary walls, backdrop, spawn. Flat-color materials (windows come in T15).
- `debug/DebugDraw.ts` with the anchors category.

**Done when:** the layout matches the spec, anchors are visible in debug draw at sensible heights along the avenue, draw calls ≤ 80, and 60 FPS.

### [x] T7 — First playable: body, motor core, fighter framework, camera
**Read:** architecture.md §4–6, movement-system.md §2–7 and §11, input-and-controls.md §3.
**Scope:**
- `physics/CharacterBody.ts`.
- movement: `types.ts`, `tuning.ts` (*all* movement sections and base defaults from §12), `MovementMotor.ts` (pipeline, registry, requests, snapshot + interpolation, events), `intents.ts`, `locomotion.ts`, `GroundState` (run gait + facing) and a minimal `AirState` (gravity, max fall, landing).
- fighters: `types.ts`, `registry.ts`, `createFighter.ts`, `spidass/definition.ts` (all overrides from §12), a placeholder `SpidassPresenter`.
- `camera/ThirdPersonCamera.ts` (look, follow, collision; FOV/distance speed effects can wait for T8).
- Respawn (F4 + fall-out); DebugDraw for capsule, velocity, ground probe; movement lines in the HUD.
- Remove OrbitControls.

**Tests:** `locomote` properties (movement-system.md §6).
**Done when:**
- Camera-relative running feels the same at fpsCap 30 / 60 / off.
- The character scrapes along buildings without sticking and auto-steps curbs.
- The camera never enters walls or the ground, and the character shows no jitter.

### [x] T8 — Complete ground locomotion
**Read:** movement-system.md §5–7, §11.
**Scope:**
- Sprint (optimistic, two-stage accel), crouch gait, profile switching with clearance (`headBlocked`), slope/step/snap tuning via the `collision` section, ramp launch (`measuredVy`).
- Camera speed FOV/distance.
- `SpeedGraph.ts` + Telemetry ring buffer.
- A headless sim-test harness (`movement/testHarness.ts`: test world, motor, scripted intents).

**Sim tests:** 45 m/s into a wall → no penetration, tangential speed kept; run start/stop times.
**Done when:** sprinting builds speed visibly on the graph; turns at speed carve without losing speed; ramps launch; tests pass.

### [x] T9 — Jumping and air
**Read:** movement-system.md §4, §8.
**Scope:** the full `AirState` (gravity multipliers, jump cut, coyote, buffered and landing jumps, air jump with directional flip and facing lock, air control via `locomote`, ceiling bonk), jump telemetry metrics, the placeholder presenter's flip rotation and landing squash, the camera landing dip.
**Sim tests:** held-jump apex and tapped-jump apex per §14.
**Done when:** the HUD's last-jump apex matches the formula; backward double jumps flip backward and carry backward; coyote and buffer are noticeable at their edges and absent when set to 0.

### [x] T10 — Slide
**Read:** movement-system.md §5, §9.
**Scope:** `SlideState` (boost + cooldown, Coulomb friction, slope gravity, steering, min/max duration, exit speed, slide jump, slide-on-land), the slide→roll transition hook (the target state comes in T11), slide telemetry, the presenter's low pose, the camera's low pivot.
**Sim test:** sliding into the lab tunnel stays low while headBlocked and stands cleanly after; never stuck.
**Done when:** sprint→slide→slide-jump keeps momentum; ramps accelerate downhill slides; slide friction changes affect an ongoing slide; no capsule pop.

### [x] T11 — Roll
**Read:** movement-system.md §10, input-and-controls.md §3.
**Scope:** `RollState` (direction, speed curve, steering, recovery cooldown, jump-cancel window), dodge buffering from the air (landing roll), roll telemetry, the presenter's tumble.
**Done when:** a Shift tap rolls on release with no accidental rolls when holding to sprint; the roll distance shows in the HUD (≈ 4–5 m); rolls from slides and landings work; a roll flows into running without a stop.

### [x] T12 — Web swing
_Deviations: a hop on ground attach, rope capped to clear the floor, a fresh press after landing, and reel speed 18 (10 was too slow to lift off the avenue). See movement-system.md §13._
**Read:** movement-system.md §13, architecture.md §4.
**Scope:**
- `selectAnchor` in `AnchorRegistry` (pure, tests with a fake LOS).
- `spidass/webSwing/`: ability, swing state (displacement mode), tuning section, tether visual.
- `ctx.setDesiredMove` in the motor, air-jump refund, debug candidate/attached highlights, swing lines in the HUD + telemetry.

**Tests:** selection (range, height, angle, LOS, score order); sim test: rope never stretches > 2 cm, no wall penetration while swinging.
**Done when:**
- Holding RMB attaches to a sensible anchor ahead with no snap or teleport.
- The pendulum feels natural, and release carries momentum into a flip.
- Chained swings down the avenue work, and the camera keeps up.

### [ ] T13 — Feel checkpoint (gate)
_Continued as the first task of `phase-2-roadmap.md` (bake + swing feel). Tick both when it's done._
User-driven. The user plays and tunes with the panel, then reports issues and pastes exported JSON. Scope: fix the reported feel bugs and bake the tuned values (see CLAUDE.md). No new features.
**Done when:** the user signs off on movement feel.

### [-] T14 — Presentation pass
_Folded into phase 2's T18._
**Read:** visual-direction.md §10.
**Scope:** `presentation/ProceduralRig.ts` + `poses.ts`; a `SpidassPresenter` with the full look (hood, visor, scarf, launchers) and all poses with blending, banking and landing squash; tether from the `handR` socket.
**Done when:** every state reads at a glance, poses don't pop, and a review confirms the presentation code writes no sim state.

### [ ] T15 — Atmosphere pass
_Deferred until after phase 4 (J Christ); budget the combat VFX, the HUD and both fighters._
**Read:** visual-direction.md §4–9.
**Scope:** shadow follow + texel snapping, the window texture with emissive, building AO + footprint decals, directional fog, the PMREM environment, the character rim light, the blob shadow, the vignette, emissive lamp bulbs.
**Done when:** the scene matches the direction (warm avenue light, cool shade, hazy depth, a readable player), and it stays within budget at medium.

### [ ] T16 — Performance and quality tiers
_Deferred until after phase 4 (J Christ); include the combat VFX, the dummy, the HUD and J Christ's props and effects._
**Read:** visual-direction.md §11–12.
**Scope:** quality tier bundles + `auto`, `PerformanceGovernor`, render scale / draw calls / triangles in the HUD, an allocation audit (a 60 s performance recording shows no GC sawtooth during play), a static-mesh and merge audit.
**Done when:** the budgets are met, tiers switch live (antialias shows the reload badge), and the governor recovers from an artificial load.
