# Copyrite Strike

Browser-based 3D third-person arena fighter. Combat lineage: Pokkén Tournament, Super Smash Bros. Movement lineage: Warframe (momentum, flow), Hollow Knight: Silksong (responsiveness). Principle: **shared foundation, unique expression**: every fighter runs on the same motor, input, camera, collision and ability systems, and adds its own mechanics through extension points.

**Current roster: Spidass, J Christ, George Pig, 4V4T4R, M-Man and F&J.** Phase 1 built the movement foundation: one fighter (Spidass), an urban sunset sandbox and a live tuning panel. Phase 2 added Spidass's full move set, percent-and-knockback damage, projectiles and a training dummy. Phase 3 rebuilt the in-play HUD with per-fighter themes. Phase 4 added J Christ, with an action gate, temporary movement profiles and props. Phase 5 adds George Pig: a bunny-hopping mud fighter with recoil oinks, a fart-jet dash, cookie meteors and a dinosaur transformation. He needs a few shared extensions: launched air entries, a surface-patch store, body resizing, camera scale, HUD forms and a push for winds. 4V4T4R added elemental combat. The local arena registers the controlled fighter as a combatant and can load a passive ally. Phase 6 reworked 4V4T4R into fewer moves that chain into each other (`docs/characters/4v4t4r.md`). Phase 7 reworked J Christ (`docs/characters/j-christ.md`, the single as-built doc). Phase 8 built M-Man (`docs/characters/m-man.md`, the single as-built doc): a whimsical flying brawler whose LMB punch combo and RMB zoom, flank and carry chain into air self-rallies. He added three shared extensions: a floor-bounce landing, a following reel and a camera look turn. The user signed him off with the current defaults, so phase 8 (`docs/phase-8-roadmap.md`) is complete. Phase 9 (`docs/phase-9-roadmap.md`, branch `feat/fnj`) built F&J (`docs/characters/f-and-j.md`, the single as-built doc): a double character whose two bodies attack together, half a beat and 45° apart, with sword swaps timed to the partner's big attacks. They added two shared extensions: the curse effect, and rig skins with their own outline. The user signed them off with the current defaults, so phase 9 is complete. Phase 5's T62 (George feel gate) and phase 1's T15–T16 (atmosphere, performance) are still open.

Out of scope until the roadmap says otherwise: fighters beyond the current roster, stocks, KOs, match flow, multiplayer, AI opponents, large maps, asset pipelines, animation libraries, audio and settings screens. Build the interfaces those will need, and nothing more.

## Stack and commands
TypeScript (strict) · Vite · three.js (`WebGLRenderer`) · `@dimforge/rapier3d-compat` · Vitest. No UI framework, ECS library, GUI library or state-management library.

| Command | Purpose |
|---|---|
| `npm run dev` | Dev server at http://localhost:5173 |
| `npm run check` | `tsc --noEmit` + `vitest run`. Must pass before a task is done |
| `npm run build` | Production build |

URL params: `?debug=1` (opens the panel and HUD on load). The selected fighter is saved from the character-select screen.

## Source layout
```
src/
  main.ts          bootstrap: Rapier init, then Game
  core/            Game (composition root), GameLoop (fixed step), EventBus, roster, constants, math helpers
  config/          param schema helpers, TuningStore (live values + persistence), presets, common sections
  input/           bindings (the only place keys are named), InputManager, ActionBuffer, TapHoldResolver
  physics/         Rapier wrapper: world, queries, CharacterBody (kinematic capsule + KCC)
  movement/        MovementMotor, core states, pure locomotion math, intents, movement tuning schemas
  fighters/        FighterDefinition/Ability types, registry, createFighter; one folder per fighter
  world/           level description → meshes + colliders, AnchorRegistry
  render/          renderer, lighting, sky, materials, performance governor
  camera/          third-person camera
  presentation/    shared procedural rig, pose library, action layer, props
  debug/           DebugDraw, Telemetry, HUD, speed graph, tuning panel
  combat/          hits, knockback, CombatWorld, projectiles, aim, training dummy
  vfx/             combat effects (render only)
  ui/              game HUD: cards, damage meter, clock, crosshair, keyboard and mouse, ability tray, theme decor
```

## Docs: read only what the task touches
| File | Read when the task involves |
|---|---|
| `docs/architecture.md` | the loop, module boundaries, fighters, abilities, events, the physics wrapper, adding a fighter |
| `docs/movement-system.md` | movement states, locomotion math, jump/slide/roll/swing, collision response, camera, movement defaults |
| `docs/input-and-controls.md` | controls, bindings, pointer lock, buffering, tap/hold, browser quirks |
| `docs/tuning-and-debug.md` | adding tunables, the F1 panel, persistence, presets, HUD, telemetry, debug draw |
| `docs/visual-direction.md` | rendering, lighting, sky/fog, the sandbox level, character look, performance budget |
| `docs/combat.md` | hits, knockback, projectiles, aim, the training dummy, the game HUD, combat VFX |
| `docs/spidass-kit.md` | any Spidass move: zip, wall crawl, enemy tether and kick, web shooter, abilities 1–4, damage values, animations |
| `docs/characters/j-christ.md` | any J Christ move, his shared extensions (action gate, movement profiles, props), look, HUD theme |
| `docs/characters/george-pig.md` | any George move: bunny hop, mud and puddles, Big Oink, Cry, dash, meteor, Dinosaur Mode; his shared extensions, look, HUD theme |
| `docs/characters/4v4t4r.md` | any 4V4T4R move: elements and switching, jet and hover, waves and ice, Bloodbend, walls, fire moves, lightning, stances, smoke, Avatar State, soul sight; her shared extensions, animation, HUD |
| `docs/characters/m-man.md` | any M-Man move: float and dodges, punch combo, zoom, flank, carry, accel and charged punch, laser, Meteor Dive, Sky Breaker, Music Man; his shared extensions (floor bounce, reel follow, camera look turn), look, cape, HUD |
| `docs/gnashers.md` | the Gnasher pack (key 7): behaviour, pile-on, knockback, planted-foot gait, hit and kill feedback |
| `docs/rattlesnake-jake.md` | Rattlesnake Jake (key −): slithering, standing on him, rush, tail gun, ammunition belts and rage, his shader and boss bar; the saved Basilisk model |
| `docs/characters/f-and-j.md` | any F&J move: formation and the camera swap, the beat, swords and shapes, big attacks, curse and haste, Aww Yeah punch, the Suit, Launch F, Blue Form; its shared extensions (curse, skin outline), look, HUD |
| `docs/characters/README.md` | the roster summary and tiers |
| `docs/gui.md` | the in-play HUD: layout, roster, fighter HUD themes, cards, meter, portraits, clock, crosshair, keyboard, mouse, ability tray, debug panel |
| `docs/phase-9-roadmap.md` | choosing or finishing a task (`phase-9-prompt.md` is the hand-off prompt; `phase-5-roadmap.md` for T62, `phase-1-roadmap.md` for T15–T16) |

## Architecture rules
1. **Fixed-step simulation** at `SIM_HZ` (60) with render interpolation. Sim code never reads frame delta or wall-clock time. Render code never writes sim state.
2. **Kinematic player.** A capsule driven by a custom `MovementMotor`. Rapier's character controller only does collide-and-slide and queries. The player is never a dynamic rigid body.
3. **States, not conditionals.** Movement is a registry of `MovementState` objects (core: `ground`, `air`, `slide`, `roll`, `airRoll`). Ability modules register fighter-specific states such as `spidass.webSwing` and `spidass.wallCrawl`. Shared code never branches on a fighter id.
4. **Fighters are composition.** A `FighterDefinition` is body dimensions, tuning overrides, capabilities, an ability-slot map, passive abilities and a presenter factory. Adding a fighter means a new folder in `src/fighters/` plus one registry line.
5. **Config is authoritative and live.** Every tunable is declared in a typed section schema and owned by `TuningStore`. Systems keep a reference to the live values object and read fields at use time. Never copy a tunable into a field at init, and never hardcode a tuning number. Constants that can't be tuned live in `core/constants.ts` or the fighter definition.
6. **A new tunable is a schema entry** with label, unit, min/max/step and default. The F1 panel renders it automatically.
7. **Semantic input.** DOM events → `InputManager` → one `InputFrame` per tick. Keys are named only in `src/input/bindings.ts`, using `KeyboardEvent.code`.
8. **Presentation is read-only.** Poses, the rig, camera effects and the tether read motor snapshots and events. They never change velocity, state or timers.
9. **One source per level solid.** Each solid is declared once and generates both its mesh and its collider.
10. **No allocation in hot paths.** Tick and render code reuse module-scope scratch vectors and quaternions.
11. **Combat is sim.** Hits, knockback, projectiles and the dummy run in the fixed step from live tuning (pooled, no cached values, no `Math.random`). VFX and the game HUD only read events and state, and write the DOM only on change.

## Conventions
- Units: m, s, m/s, m/s². Config angles are in degrees, converted at use. Durations are in seconds, never ticks.
- +Y is up. Yaw 0 faces −Z (the three.js camera convention): forward = (−sin yaw, 0, −cos yaw). The character's origin is at its feet. Models face −Z in local space.
- Sim code may use three.js *math* classes (`Vector3`, `Quaternion`, `MathUtils`) but never scene or render classes. No `Math.random()` or `performance.now()` in sim code; use sim time.
- Every Rapier call goes through `src/physics/`, because its API changes between versions.
- One responsibility per file, about 300 lines at most. Pure math lives in its own file with Vitest tests.

## Controls (Spidass)
WASD move (camera-relative) · Space jump / double jump / wall jump · Shift: hold to sprint, tap to dodge-roll (air roll in the air) · Ctrl slide (C is also bound) · RMB hold: web swing, or web the enemy under the crosshair (release yanks it in) · LMB: hold to shoot webs; while swinging, zip to the anchor; while webbing an enemy, drop kick; during a double-jump flip, 5-web spread · 1 electric web · 2 concussive 360 · 3 spider drone (again: recall) · 4 web bomb · while webbed to the drone, WASD/Space/Ctrl fly it and LMB zips only when you look at it · move into a wall to crawl · P reset dummies · F8 spawn or clear enemies (off by default) · in the Colosseum 8 / 9 / 0 spawn a small / medium / big enemy 7 spawns a Gnasher pack and − (minus) summons Rattlesnake Jake (P clears them all; dodge to throw off a pile) · MMB, 5–6 reserved · F1 tuning panel · F2 HUD · F3 debug draw · F4 respawn · Tab fighter select (click to switch, arrows or mouse wheel to browse, Enter to confirm, Tab to go back, Esc for the start menu).

## Controls (J Christ)
Movement keys as Spidass (second jump: cloud jump) · LMB throw the book (again while it's out: recall) · RMB throw flasks (several at once, no reload) · 1 Surf Mode for 20 s (again: get off) · 2 Water to Wine (swap the flask's mode) · hold 3 Breakdance · 4 Ascend and draw the sword (again: stow; while it is drawn: LMB chops, hold for a faster combo (the first chop out of a sprint is an uppercut; in the air LMB is a forward slam), RMB hold spins (a top on the ground, flips in the air; Shift while flipping drives down), 1 throws the sword and dives after it (in the air: Holy Slam), 3 tosses (a third jump in the air), 2 is blank) · P and F1–F4 as Spidass.

## Controls (George Pig)
Movement keys as Spidass, but holding Shift bunny-hops instead of sprinting (second jump: belly-slap air jump) · LMB throw mud (hold while hopping: throw → hop → splash) · RMB Big Oink (shove and recoil, 3 charges) · 1 Cry (water patches speed him up) · 2 Backflip Dash · 3 Cookie Meteor · 4 Dinosaur Mode (as a dinosaur: hold LMB to chomp and tail-combo, hold RMB to roar, hold Space to charge a smash jump and release to leap, hold Shift to stomp-hop with a slam each landing, 4 again ends it) · P and F1–F4 as Spidass.

## Controls (4V4T4R)
Movement keys as Spidass. LMB = LMB or Q, RMB = RMB or E · 1 cycles Air → Water → Earth → Fire → Air (hold Ctrl or C to cycle backward) · 2 technique · 3 stance for the current element (lasts across switches) · 4 Avatar State · soul sight is always on · P and F1–F4 as Spidass. Full map: `docs/characters/4v4t4r.md` §1.
- **Air:** hold Space in the air to jetpack (no air jump) · sprint is the air scooter; Space from it sends the ball on as a projectile · LMB alternating diagonal wind slashes · RMB tap windbox, hold to inhale and release a charged one · 2 glide (Shift dives).
- **Water:** LMB wave ramp (hold: a stream) · RMB freeze waves into ice ramps, again to thaw · 2 Bloodbend: lift and pin an enemy, or slam an airborne one.
- **Earth:** LMB stomp up a wall (up to 4) · RMB tap launch the aimed wall, hold to pull it overhead and release to throw · 2 empty.
- **Fire:** hold Space in the air to hover · LMB alternating fire punches · RMB fire clap ring, or in the air a fire dive slam · 2 lightning strike · fire and lightning detonate walls.
- **Avatar State:** WASD fly, Space up, Ctrl down · hold LMB to stream all three elements · hold RMB to rebuild the rings · 1–3 off · 4 again ends it.

## Controls (M-Man)
He floats, never walks. WASD float-move (strafing lies him on his side) · Space tap jump, hold to fly toward the camera (no air jump; Shift boosts a little) · Shift hold sprint, tap a directional dodge (front roll, barrel rolls, a braking back roll) · LMB tap jab, hold a 6-punch loop · RMB tap burst, or at an enemy flank behind it (the next LMB smashes) · RMB hold zoom (LMB fly-by punches; hold 1 to laser while flying; flying into an enemy carries it: LMB launch-punches it, releasing RMB throws it up; after 3 s an accel phase charges a big punch, timed with LMB) · hold 1 laser eyes (carrying: heat vision) · 2 Meteor Dive · 3 Sky Breaker (airborne; carrying: spike) · hold 4 Music Man · P and F1–F4 as Spidass.

## Controls (F&J)
Movement keys as Spidass, for both at once (double jump: J's hand launches F). The other one answers every attack from 45° to the side. 1 swaps who you control (the camera turns 45°; nobody moves) · 2 swaps the sword and J's matching shape: grass + spiky ball → night + hammer → demon blood + bat · P and F1–F4 as Spidass. Full map: `docs/characters/f-and-j.md` §1.
- **As F:** hold LMB for the sword combo; every few beats J's big attack sets the enemy up for the next sword · RMB grass: hold to snare and slam, tap to yank to J; night: haste; demon: hold and release a cleave · 3 Aww Yeah punch · 4 the Suit (LMB and RMB punch left and right, as fast as you click; in the air either is a ground punch onto the ring; hold both for a thunderclap, hold Space for an elbow drop, 4 again ends it).
- **As J:** hold LMB for the flurry · RMB his shape: hold to spin the ball and release to throw it, grab and hammer, or the bat (2 right after a hit: F cuts them after the hammer, or snares them out of the air after the bat) · 3 load F, aim, LMB launches him (1 swaps in flight) · 4 Blue Form (WASD fly, Space up, Ctrl down, Shift faster; LMB flurry, RMB hold five grabbing arms; F fights alone; 4 again ends it).

## Working rules for implementation sessions
1. Read this file, then only the docs the task touches. Don't regenerate or restate the architecture.
2. Look for an existing system before writing one, and extend it rather than duplicate it.
3. Stay inside the task's scope. Prefer targeted edits to rewriting working code.
4. Add no dependency or abstraction without a concrete present need, and state that need in your summary.
5. Tunables go through `TuningStore` schemas (and so into the panel), never into scattered constants.
6. Run `npm run check`. For feel or visual work, also run the dev server and check in the browser: clean console, about 60 FPS, sane HUD values.
7. Update docs only when the architecture, controls or status change. Tick the roadmap checkbox once a task's "Done when" is met.
8. **Commit progress continuously.** Work on the phase's feature branch, never `master`; the roadmap names it. Commit when each roadmap task's "Done when" holds and `npm run check` passes, and again after fixes the user asks for at a checkpoint. Commit under the repo's configured git identity (the user's), with no `Co-Authored-By` line or other Claude attribution. Messages: `T<n>: <task title>`, or `Checkpoint <n>: <what changed>`. Don't push unless the user asks.
9. End with a short summary: files changed, key decisions, open issues or tuning notes. Don't paste whole files.

**Baking tuned values:** when the user pastes JSON exported from the F1 panel, write fighter-scoped values into that fighter's `definition.ts` tuning overrides and common values into the section schema defaults. Then tell the user to press *Reset all*, so their stored overrides don't hide the new defaults.
