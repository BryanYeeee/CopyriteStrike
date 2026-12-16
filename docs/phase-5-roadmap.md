# Phase 5 roadmap: George Pig

**How to run it:**
- Work from the first unchecked task, in order, and stop at the next ⏸ (the user reviews there).
- Tick a box when its *Done when* holds. Add one line under a task only if something deviates from the docs.
- Mechanics come first and look comes later: placeholder boxes are fine until a task asks for the look.
- The spec is `docs/characters/george-pig.md` (§ numbers below refer to it).

**Checks for every task:**
- `npm run check` passes, including Spidass's and J Christ's existing sim tests. Both must play exactly as before.
- Play the visible changes after choosing George from the character-select screen, with a clean console at about 60 FPS.
- New tunables are schema entries in `george.<id>` sections and show in the F1 panel.
- Checkpoint reports include screenshots or short descriptions of what to try.

**Relation to the other phases:** phase 4's T47 (J Christ feel gate) and phase 1's T15–T16 (atmosphere, performance) are still open and can be signed off at any checkpoint here.

---

### [x] T48 — Shared plumbing for launches and patches
**Read:** george-pig.md §2 (the T48 rows), §13 (the store); movement-system.md §8.
**Scope:**
- `AirState.enter` payload: `launched` (no coyote, no jump cut; the half-gravity leapfrog as for `jumped`) and `coyote` (arms coyote whatever the previous state).
- `fighters/Cooldown.ts`, a copy of the fighters' `cooldown.ts`. Don't touch Spidass's or J Christ's copies.
- `world/SurfacePatches.ts`: the pooled, kind-agnostic store in §13, with no fighter imports.

**Tests:** `launched` leaves no coyote jump and isn't cut by releasing Space; `coyote` arms coyote from any state; `SurfacePatches` (lifetimes, per-owner recycling, floor flag, `nearestFloor`, live radius with captured scale, `clear`).

**Done when:** all tests pass and Spidass and J Christ play as before.

### [x] T49 — George on the motor
**Read:** george-pig.md §1, §3, §4.1, §4.3–4.6, §14 (look only).
**Scope:**
- `fighters/george/definition.ts` with the §4.6 movement profile, and the registry line. Only the modules this task needs: `GeorgeBody` (pig form only: `scale`, `chestHeight`, `handPoint`, and `pigSet` with `speedFactor()` = 1, re-installed each tick when `motor.tuning` differs).
- A first-pass `look.ts`: the round pink pig, big head and snout, tee, sneakers, curly tail.
- `GeorgePresenter` with the walk waddle, the belly-slap jump and air jump (no flips), and the fart puff (`george.puff`).
- `FighterUi` colours with `decor: null` until T60. An empty `actionRules.ts`.

**Tests:** his jump peaks lower and lands sooner than J Christ's; loading him leaves Spidass's and J Christ's sections untouched; `pigSet` is active after spawn and after respawn.

*Deviation:* `MotorApi` gains read-only `tuning` and `body` (the motor already had both), so `GeorgeBody` can read the active profile and its size through the ability context.

**Done when:**
- Choosing George spawns him; he walks at an ordinary pace, jumps briskly, slides and rolls fast.
- Both jumps play the belly slap and a tiny puff, and never flip.
- His F1 sections are separate, and switching fighters keeps everyone's saved values.

### [x] T50 — Bunny-hop run
**Read:** george-pig.md §4.2, §12 (hop rows); movement-system.md §6–7.
**Scope:**
- The `george.hop` state (grounded gait, sim hop clock, landing event, `coyote` payload off ledges) and `BunnyHopAbility` (passive; requests the state on `sprintConfirmed` with input).
- `george.hop` tuning.
- The presenter's hop arc, squash and stretch, and the arc blending out into a real jump.
- A `HopTargets` constructor parameter on the state that returns nothing yet (T52 fills it).

**Tests:** a Shift tap rolls and never hops; hopping is faster than walking; landings arrive at the hop rate; hops never change `airJumpsLeft`; Space from a hop is a ground jump with the air jump still available; roll, slide and a ledge (with coyote) work from a hop; releasing Shift returns to `ground` at once.

*Deviation:* `common.leaveGround` takes an optional payload for the air state, so the hop can pass `{ coyote: true }`.

**Done when:** holding Shift turns the walk into one continuous, fast, bouncy hop gait that turns responsively, and every jump, slide and roll still works out of it.

⏸ **Checkpoint 1:** the user plays his movement and tunes the hop.

### [x] T51 — Mud ball and puddles (LMB)
**Read:** george-pig.md §5, §12, §13.
**Scope:**
- `GroundPatchesAbility` (`george.patches`): owns and ticks the `SurfacePatches` instance; landing detection; the splash; `reset` clears his patches.
- `MudAbility`: the aimed throw, windup, hold cadence, the `mud` gate entry; `george.mudBall` kind; puddles on impact (world normal, or the ground below a hit combatant).
- `george.mud` and `george.puddle` tuning; the `mud` and `oink` gate rules from §12 (oink arrives in T53).
- Placeholder shovel and bucket props; the scoop and throw actions.
- `PuddleView` (instanced discs on any surface, bubbling) and `MudSplash`.

**Tests:** puddles appear on floors and walls with the right normals; only floor puddles splash; one splash per landing with overlapping puddles; the puddle is spent; the splash hits every dummy in range once; puddles expire at their lifetime and recycle past `puddleMax`.

**Done when:**
- LMB throws a visible mud ball that leaves a bubbling puddle for about 5 s, on whatever it hits.
- Jumping into his own puddle splashes the dummy.

### [x] T52 — Mud-hop (signature)
**Read:** george-pig.md §6.
**Scope:**
- Lead throws while hopping (target, ballistic solve, `mudHopEvery` cadence at takeoffs, `throwScheduled`, the hop-target tag).
- Hop targeting in `george.hop`: candidates, acquisition window, time flex, bounded steer, break angle.
- `george.mudHop` tuning; F3 debug draw of the target, the predicted landing and the candidates; the MUD-HOP tag.

**Tests:** see george-pig.md §18 (mud-hop): lands in the lead puddle and splashes with no position jump; no candidate → a normal hop; never targets aimed, old, water, blocked or foreign patches; steering away drops the target; the default timing leaves the puddle down before he arrives.

**Done when:** hopping with LMB held settles into throw → hop → splash on its own, while WASD can still steer him off the line.

### [x] T53 — Big Oink (RMB)
**Read:** george-pig.md §7, §12.
**Scope:**
- `OinkAbility`: pitch gain, the cone hit, recoil (air and ground; the ground uses `launched`), air decay, charges, recovery, buffer, `cancels: ['mud']`.
- `george.oink` tuning; the oink action and the wave rings; the `OINK ●●○` status.

**Tests:** see george-pig.md §18 (oink).

**Done when:** RMB shoves the dummy away inside the cone, and three aimed oinks in a row carry George well across the sandbox (down-and-behind drives him forward and up), then he has to wait for charges.

⏸ **Checkpoint 2:** the user plays LMB, the mud-hop rhythm and oink chains.

### [x] T54 — Cry (1)
**Read:** george-pig.md §8, §13 (water patches, boost).
**Scope:**
- `CryAbility`: the cast, the sunflower patches, the `cry` gate entry, the cooldown.
- The water boost in `GroundPatchesAbility`, through `GeorgeBody.waterBoost` and the profile getters; the BOOST tag.
- `george.cry` tuning; tear droplets, the water-patch view and footstep splashes.

**Tests:** patches at the deterministic offsets, skipped with no floor; standing in one raises the walk and hop caps, which fall back after `cryBoostDuration`; only his own water patches count.

**Done when:** 1 makes a tear fountain that leaves water patches, and running or hopping through them is noticeably faster for a moment.

### [x] T55 — Backflip Dash (2)
**Read:** george-pig.md §9, §12.
**Scope:**
- The `george.dash` state (flip, puff, jet, recovery; contact, wall bonk, belly-slide handoff with refill) and `DashAbility`.
- `george.dash` tuning; placeholder backflip, belly squash, tackle pose and fart jet.

**Tests:** see george-pig.md §18 (dash).

**Done when:** from the ground he flips, belly-bounces and rockets head first where he's looking; from the air he rockets at once; it hits the dummy once and lands into a belly slide.

### [x] T56 — Cookie Meteor (3)
**Read:** george-pig.md §10.
**Scope:**
- `MeteorAbility`: targeting, the cast, the forming view, the homing projectile with lock, the impact blast, `combat:explosion`.
- `george.meteor` tuning; the cookie, fragments and crumbs.

**Tests:** see george-pig.md §18 (meteor).

**Done when:** 3 summons a cookie that lands on a dummy in front of him (or ahead of him without one), with a crumbly explosion, every few seconds.

⏸ **Checkpoint 3:** the user plays 1–3.

### [x] T57 — Dinosaur Mode mechanics (4)
**Read:** george-pig.md §2 (T57 rows), §3, §11.1–11.3, §12.
**Scope:**
- Shared: `CharacterBody.fits` and `resize`; `MotorApi.body`, `canResizeBody`, `resizeBody`; `motor.reset` restores the body; the aim origin and camera follow the body; `FollowContext.scale()`; `AbilityModule.cameraScale?()` and `slotStatus?()`.
- `GeorgeBody.setForm` and `dinoSet`; `DinoModeAbility` phases, the `george.transform` state, the fit check and "No room", the timer, 4 again, the exit deferral, the cooldown, `reset`.
- Claims LMB and RMB while transformed (no attacks yet); the status `timer`.
- `george.dino` tuning. Placeholder: the pig rig scaled up and tinted green.

**Tests:** see george-pig.md §18 (Dino Mode: refused where it doesn't fit; body, profile and camera scale change and change back; respawn restores the pig). Also: Spidass's and J Christ's aim origins and camera are unchanged (scale 1).

**Done when:** 4 makes George eat the toy and become a 4 m dinosaur with heavy movement and a pulled-back camera for 15 s, and he always comes back cleanly: in the air, with 4 again, or on respawn.

### [x] T58 — Dinosaur attacks and enhanced abilities
**Read:** george-pig.md §2 (`Combatant.push`), §11.4–11.6.
**Scope:**
- Shared: `Combatant.push` on `TrainingDummy`.
- The chomp and tail combo (`tailAngle`, the swept sector, per-step hit sets, the `dinoAttack` gate entry, `actionScale`); the roar (onset hit, push, `dinoRoar`).
- Enhanced Cry, Dash and Meteor (`george.dinoMeteor`); dinosaur statuses through `slotStatus`.
- `george.dinoAttack` tuning; F3 draws the hitboxes.

**Tests:** see george-pig.md §18 (combo order, one hit per target per step, the roar pushes without hitstun, a dinosaur meteor keeps its size after he shrinks).

**Done when:** as a dinosaur, LMB cycles chomp → tail → reverse tail → chomp with heavy, wide hits, RMB roars the dummy across the ground, and 1–3 are visibly bigger versions.

⏸ **Checkpoint 4:** the user plays Dino Mode.

### [x] T59 — Dinosaur presentation
**Read:** george-pig.md §2 (rig skeleton), §11, §14.
**Scope:**
- Shared: the `ProceduralRig` skeleton override.
- `dinoLook.ts` and the dinosaur rig in `GeorgePresenter`; the toy prop on the back.
- The eat sequence, the growth burst and swap, the shrink; dinosaur walk, stomp-run, jump, slide and roll; chomp (jaw), tail swings (from `tailAngle`) and roar; the roar wind.

**Done when:** the transformation reads as one continuous moment (toy → gulp → burst → dinosaur), the tail visibly sweeps where it hits, and nothing pops on the way back.

### [x] T60 — George HUD
**Read:** george-pig.md §2 (forms), §15; gui.md §3, §13, §18.
**Scope:**
- `GEORGE_DECOR`, `GEORGE_DINO_DECOR` and the icons (both sets).
- Shared: `FighterDefinition.forms`, `AbilityModule.form()`, `Fighter.form()` and `Fighter.ui`; `Game` pre-renders the form portraits and rebuilds the HUD on a form change.
- All statuses, tints, tags and hints from §15.
- *Deviation:* the module hook is `AbilityModule.hudForm()`, because `GeorgeBody.form` is already a property; `Fighter.form()` and `Fighter.ui` are as specified.

**Done when:**
- His HUD reads toy blue and yellow with block, stud and mud decor, and Spidass's and J Christ's HUDs are unchanged.
- Transforming swaps the portrait, colours and decor to the dinosaur's, and back.
- The 4 tile counts down while transformed, and RMB shows the oink charges.

### [ ] T61 — Look and animation polish
**Read:** george-pig.md §4, §14.
**Scope:** the final pig look; shovel, bucket and toy props; idle, hop, scoop, throw, oink, cry, backflip and meteor-cast animations; VFX polish within the §14 budget.

**Done when:** every move in §14's table has its animation, and a full kit run stays at about 60 FPS.

⏸ **Checkpoint 5:** the user reviews the full kit.

### [ ] T62 — Feel gate
User-driven. The user plays and tunes; bake their exported values (see CLAUDE.md). Fix feel issues with no new features. Settle the provisional decisions in george-pig.md §19.

**Done when:** the user signs off.
