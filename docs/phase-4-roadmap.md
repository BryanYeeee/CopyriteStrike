# Phase 4 roadmap: J Christ

**How to run it:**
- Work from the first unchecked task, in order, and stop at the next ⏸ (the user reviews there).
- Tick a box when its *Done when* holds. Add one line under a task only if something deviates from the docs.
- Mechanics come first and look comes later: placeholder boxes are fine until a task asks for the look.

**Checks for every task:**
- `npm run check` passes, including Spidass's existing sim tests. Spidass must play exactly as before.
- Play the visible changes after choosing J Christ from the character-select screen, with a clean console at about 60 FPS.
- Checkpoint reports include screenshots or short descriptions of what to try.

**Relation to the other phases:** phase 3's T36 (the GUI review) can be signed off at any checkpoint here. Phase 1's T15–T16 (atmosphere, performance) come after this phase.

---

### [x] T37 — Shared plumbing
**Read:** characters/j-christ.md §2–3; architecture.md §4; movement-system.md §3.
**Scope:**
- `ActionGate`, `FighterDefinition.actions`, `AbilityContext.gate` and `AbilityContext.module(id)`.
- `AbilityModule.reset()`, called on respawn.
- `MotorApi.useTuning` with clamp and refill, `motor.baseTuning`, and `overlayTuning`. Make `Game.ts`'s captured `motor.tuning` reads live.
- Namespaced `PoseId`.
- Move `blastDamage` to `combat/blast.ts`.
- `ProjectileKind.look` (`'sheet'`, `'hidden'`) and `tint`.
- The F1 Fighter picker.

**Tests:** `ActionGate` (blocks, `*`, busy states and exemptions); `overlayTuning` (live overrides, live fall-through, nothing copied); `useTuning` (clamping, refill, `reset` swapping back).

**Done when:**
- All tests pass, and Spidass plays as before.
- The picker lists Spidass (J Christ appears in T38).

### [x] T38 — J Christ on the motor
**Read:** characters/j-christ.md §1, §4, §11 (look only).
**Scope:**
- `fighters/jchrist/definition.ts` with the §4 movement profile, and the registry line.
- A first-pass `look.ts`: robe, hair, beard, mantle, sandals.
- `JChristPresenter` with the soaring jump and fall poses, `cloudLift` and the cloud effect (`jchrist.cloud`).
- `FighterUi` colours, with `decor: null` until T46.
- Empty `actionRules.ts`.

**Tests:** his jump peaks higher and lands later than Spidass's; Spidass's sections are untouched by loading him.

**Done when:**
- Choosing J Christ from the character-select screen spawns him, and his movement feels slower on the ground and floatier in the air.
- The second jump makes a cloud and no flip.
- His F1 sections are separate from Spidass's, and switching back and forth keeps both fighters' saved values.

### [x] T39 — Props and the cross
**Read:** characters/j-christ.md §5.
**Scope:**
- `presentation/Prop.ts`.
- The `back` socket and `getSocketFrame` in `ProceduralRig`.
- The book in `handL`, the flask in `handR` with its mode colour, and the cross on `back` with its chest strap.
- `CrossBoard` with `crossBoardShape(m)`.
- A temporary debug slider for the morph, removed in T45.

**Tests:** `crossBoardShape` ends and continuity.

**Done when:**
- All three props stay attached through run, jump, slide and roll.
- The morph slider turns the cross into a board and back smoothly, with no part jumping.

⏸ **Checkpoint 1:** the user plays his movement and reviews the look and the props.

### [x] T40 — Book (LMB)
**Read:** characters/j-christ.md §3, §6.
**Scope:**
- The `Book` sim entity and `BookAbility`, with recall and the `bookOut` gate entry.
- The prop's free flight (interpolated, spinning, scaled) and the catch blend.
- Throw and catch actions.
- `jchrist.book`.

**Tests:** it returns to a moving catch point; no teleports; one hit per phase; a wall sends it back; the timeout speed-up; LMB while out recalls and never throws a second book.

**Done when:**
- The book curves out, grows, swings round, shrinks and lands in his hand while he runs, slides and jumps.
- It can hit the dummy twice per throw.

### [x] T41 — Flask and Water to Wine (RMB, 2)
**Read:** characters/j-christ.md §3, §7; combat.md (projectiles, the blast).
**Scope:**
- `WaterToWineAbility` and `FlaskAbility`.
- `flaskSection` → `jchrist.holyWater` and `jchrist.wine`; `jchrist.waterToWine`.
- The splash through `forEachInRadius` and `blastDamage`.
- Refill and `flaskOut`.
- The flying flask prop, the refill sparkle, the swap swirl and `Splash.ts`.

**Tests:** the modes differ in speed and radius; nothing throws during a refill; toggling mid-flight changes the next flask only.

**Done when:**
- Holy water flies fast with a small cyan splash; wine flies slow with a big burgundy one.
- The flask visibly leaves and returns to his hand.
- The mouse caption reads HOLY WATER or WINE.

### [x] T42 — Ascend (1)
**Read:** characters/j-christ.md §3, §8.
**Scope:**
- The `jchrist.ascend` state and `AscendAbility`.
- The Y pose and the aura.
- `jchrist.ascend`.

**Tests:** cancels horizontal speed; rises within the speed cap; a ceiling ends the rise; 1 again goes to recovery; it hands over to `air` with air jumps unchanged; the gate blocks the book and flask during the rise.

**Done when:**
- From a sprint, 1 stops him and launches him straight up with a glowing Y pose.
- Under an overhang, he stops cleanly with no jitter.

### [x] T43 — Breakdance (hold 3)
**Read:** characters/j-christ.md §3, §9.
**Scope:**
- The `jchrist.breakdance` state and `BreakdanceAbility`.
- Page projectiles (`look: 'sheet'`).
- The windmill and the open, fluttering book.
- `jchrist.breakdance`.

**Tests:** pages only while held; pages out when released keep flying; every lock clears on release; waits while the book is out; deterministic jitter.

**Done when:**
- Holding 3 spins him and fans pages that hit the dummy.
- No other ability or jump works until release, and then control returns at once.

⏸ **Checkpoint 2:** the user plays LMB, RMB and 1–3.

### [x] T44 — Surf Mode mechanics (4)
**Read:** characters/j-christ.md §3, §10 (phases, profile, endings).
**Scope:**
- `SurfAbility`: mount, riding, ending, 4 again, cooldown and `reset`.
- The `surfSet` overlay, and the `surfMount` and `surfing` gate entries.
- `jchrist.surf`.
- Placeholder: the board is a flat box under his feet.

**Tests:** four jumps while surfing, refilled on landing; the overlay is installed and removed; expiry in the air waits for landing or the grace; respawn restores the base profile and jump count.

**Done when:**
- 4 makes him faster and floatier, with four jumps, for 20 s.
- It always ends cleanly, even in mid-air or with 4 pressed again.

### [x] T45 — Surf Mode presentation
**Read:** characters/j-christ.md §5, §10 (presentation), §11.
**Scope:**
- The mount sequence (cross off the back → flip and morph → under the feet).
- Hover, bob, rock and weave, with the lag.
- Kickflip, ollie, shove-it and heavenly 360.
- The dismount back onto the back.
- Remove the T39 morph slider.

**Done when:**
- The cross never pops from place to place.
- Each of the four jumps looks different.
- The board weaves when turning and floats when still.

### [x] T46 — J Christ HUD
**Read:** characters/j-christ.md §12; gui.md §3, §13, §18.
**Scope:**
- `JCHRIST_DECOR` and the icons.
- `AbilityStatus` icon, tint, timer and hold, drawn by `MouseView` and `AbilityTray` (swap flash, HOLD badge, timer ring).
- `Fighter.jumpPips()` on the Space key.
- Tags and hints.

**Done when:**
- His HUD reads gold and ivory with halo and sunburst decor, and Spidass's HUD is unchanged.
- RMB shows the right flask or glass at all times.
- The 4 tile counts down while surfing, and Space shows the jump pips.

⏸ **Checkpoint 3:** the user reviews the full kit.

### [ ] T47 — Feel gate
User-driven. The user plays and tunes; bake their exported values (see CLAUDE.md). Fix feel issues with no new features.

**Done when:** the user signs off. Next: phase 1's T15 and T16.
