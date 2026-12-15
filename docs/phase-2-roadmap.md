# Phase 2 roadmap: Spidass kit and combat sandbox

**How to run it:**
- Work from the first unchecked task, in order, and stop at the next ⏸ (the user tests there).
- Tick a box when its *Done when* holds. Add one line under a task only if something deviates from the docs.

**Relation to phase 1:** phase 1's T14 is folded into T18. T15–T16 (atmosphere, performance) come after T28 and must include the combat VFX in their budget.

---

### [x] T13 — Bake tuned values, tighten the swing (closes phase 1)
**Read:** CLAUDE.md (baking), movement-system.md §13.
**Scope:**
- Bake the user's export:
  - Into `spidass/definition.ts`, keeping its other overrides:
    - ground: sprintSpeed 28.2, reverseAngle 113, groundTurnGrip 94
    - air: gravity 18, fallGravityMultiplier 2, jumpCutGravityMultiplier 3, maxFallSpeed 90, airAccel 58, jumpVelocity 8.8, airJumpVelocity 17.6
    - slide: slideEntryBoost 15, slideBoostMaxSpeed 36.5, slideFriction 3.5, slideExitSpeed 9.3, slideJumpBoost 9.5
    - roll: rollSpeed 35, rollDuration 0.17, rollSteering 87
  - Into the `webSwing/tuning.ts` defaults, since only Spidass has that section: reelSpeed 40, anchorMaxDistance 120.
  - Widen the ranges these values hit: slideEntryBoost max 30, reelSpeed max 80, anchorMaxDistance max 200.
- Swing feel (movement-system.md §13):
  - `swingGravity` (absolute) replaces `swingGravityScale`.
  - Add `tetherMaxLength` and `releaseAimBlend`.
  - swingSteerAccel 20.
- Fix sim tests that depended on the old values.

**Done when:**
- Tests pass.
- A long-range attach reels to ≤ tetherMaxLength, and the half-swing is ≈ 2.6 s (it was ≈ 7.6 s).
- The user has been told to press *Reset all*.

### [x] T17 — Movement additions
**Read:** movement-system.md §2–4, §8, §12; spidass-kit.md §1.
**Scope:**
- Motor: `ctx.wall` from the move step; snapshot `wallTouching`, `wallNormal`, `airRollsLeft`, `aimDir`.
- The core `airRoll` state with its `roll`-section params and the `airRoll` capability; `movement:airRolled`.
- Directional flips: facing = camera look; `airJumped.dir`.
- The bigger Spidass body. Camera `pivotHeight` / `lowPivotHeight` defaults ×1.14 (1.75 / 1.08).
- The placeholder presenter scales with the body and flips about `up × dir`.

**Sim tests:**
- Air roll: entry v.y ≤ −airRollDownSpeed; one per airtime; refills on landing; landing mid-roll → ground roll.
- Flip: dir = wishDir, facing = camera yaw.
- Wall info: running into a tower sets `touching` with the right normal; open ground doesn't.

**Done when:**
- A Shift tap in the air rolls and dips, and a second tap waits for a landing roll.
- W/A/S/D double jumps flip the matching way.
- The lab tunnel still works with the bigger body.

### [x] T18 — Rig and animation pass (was phase 1's T14)
_Deviations: the body is one rigid-skinned mesh per material, not a mesh per bone, to save draw calls. The animation knobs are a new `spidass.anim` section._
**Read:** visual-direction.md §10, spidass-kit.md §11.
**Scope:**
- `presentation/ProceduralRig.ts`, `poses.ts`, and `ActionLayer.ts` (upper-body and full-body one-shots with blend in/out).
- The full Spidass look (hood, visor, scarf, launchers) at the new size, and every phase-1 pose.
- New animations:
  - the procedural swing;
  - directional flips;
  - the slide-jump corkscrew;
  - the air-roll somersault.
- Ability animations arrive with their abilities: adding one must be a single `ActionLayer` entry.

**Done when:**
- Every state reads at a glance, and swinging looks like swinging (body follows the rope, legs pump).
- No pose pops.
- The presenter writes no sim state.
- Files stay ≤ 300 lines.

⏸ **Checkpoint 1:** the user tests movement, swing and animations, and may paste a new export to bake.

### [x] T19 — Ability plumbing and web zip
**Read:** architecture.md §4, spidass-kit.md §1–2.
**Scope:**
- Plumbing:
  - `AbilityContext.buttons` with claims;
  - `FighterDefinition.passives`;
  - module run order;
  - `AbilityModule.status()`;
  - the busy-state rule.
- `ZipState` with the `webZip` section, and the press-again rule after a zip. Zip pose.

**Tests:**
- A claimed press is invisible to later modules until it is released.
- Zip sim test: in open air, it reaches the anchor and pops up; releasing RMB cancels and keeps momentum.

**Done when:**
- LMB while swinging yanks Spidass quickly toward the anchor.
- Space mid-zip slingshots.
- A zip never passes through a wall.

### [x] T20 — Wall crawl and wall jump
_Deviations: the zip-jump bonus also applies when the wall is touched just after a zip arrives (timed from the arrival). Sandbox anchors sit outside tower corners, so a zip pops into a wall rather than ending against it. A mantle also needs a ledge within `mantleReach`, or brushing a corner while climbing fired one in mid-air._
**Read:** spidass-kit.md §3, §11.
**Scope:**
- `WallCrawlAbility` (passive), `WallCrawlState`, and the `wallCrawl` section.
- Zip → wall hand-off with the zip-jump bonus.
- Mantle, and sprint wall-run entry.
- Crawl animation.

**Sim tests:**
- Jumping into a tower sticks, and W climbs at crawlSpeed.
- The roof edge mantles onto the roof.
- A wall jump leaves along the normal, with no re-stick inside the cooldown.
- Curbs and step boxes never start a crawl.

**Done when:**
- Zip to a tower → stick → Space inside the window launches clearly further than a late jump.
- Crawling feels sticky and camera-relative.
- Outer corners drop you cleanly.

⏸ **Checkpoint 2:** traversal test.

### [x] T21 — Combat core and training dummy
_Deviations: extra tunables for numbers the doc fixes or omits (test-hit values, smallest bounce, hit shake time, and a new `vfx` section for flash, tumble, squash and sparks). `Combatant` also exposes `facingYaw` for the launch-direction fallback._
**Read:** combat.md §1–5, §8, §11; architecture.md §6.
**Scope:**
- `combat/` types, knockback, hitTests, CombatWorld and tuning; `combat:*` events.
- The dummy (sim + presenter), placed from the level's `trainingDummy`.
- `training.resetDummy` on P, and the debug hit buttons.
- Camera hit shake, `HitSparks`, and a `Fighter.percent` field.

**Tests:**
- Knockback properties (combat.md §4).
- Ray/segment vs capsule: hits, misses, end caps, a parallel ray, a start inside.
- Dummy sim test: a hit at 100 % launches further than at 0 %; it settles on the ground; a reset restores spawn and 0 %.

**Done when:** the debug button launches the dummy further as its percent climbs; it tumbles, bounces off buildings and settles; P resets it.

### [x] T22 — Aim and game HUD
_Deviations: the cards are also re-checked at 10 Hz (written only on change), so a percent set without a hit shows up. On windows under 1220 px the ability bar sits above the cards._
**Read:** combat.md §6, §9; input-and-controls.md §2.
**Scope:**
- `InputFrame.cameraPosition`, and `combat/aim.ts` → `ctx.aim`.
- `ui/`: fighter cards, `percentColor`, popups, crosshair.
- The ability bar from `status()`, with placeholders until the abilities exist.

**Tests:** `percentColor` stops; the aim ignores geometry between the camera and the player.

**Done when:**
- The HUD reads at a glance in play (Spidass 0 %, the dummy live), and the crosshair reacts to the dummy.
- There are no per-frame DOM writes.
- Pointer lock and the F1 panel still work.

⏸ **Checkpoint 3:** combat core test.

### [x] T23 — Projectiles and web shooter
**Read:** combat.md §7, §10; spidass-kit.md §1, §5, §11.
**Scope:**
- `Projectiles.ts`, `vfx/ProjectileView`, `vfx/WebSplats`, `spidass/hands.ts`.
- `WebShooterAbility` with the `webShooter` section: hold-fire, fall-off, double-jump spread.
- Arm aim and recoil.

**Tests:**
- A projectile hits a capsule and stops at a wall in front of it.
- It arcs down after straightTime, and never hits its owner.
- The pool recycles without allocating.
- The spread fires exactly spreadCount webs, once per air jump.

**Done when:**
- Held LMB streams webs that land under the crosshair at mid range and visibly drop at long range.
- Splats stick to walls.
- The spread fires as the flip ends.

### [x] T24 — Enemy tether, yank, drop kick
**Read:** spidass-kit.md §4, §11.
**Scope:**
- Enemy targeting on the RMB press; hold and constraint; yank.
- `KickState`, with the contact hit and the backflip bounce.
- The `webTether` section; yank and kick animations.

**Sim test:** the kick reaches a standing dummy, hits once and bounces Spidass back and up; a wall between them aborts it.

**Done when:** RMB on the dummy webs it, releasing pulls it in, and LMB while holding drop-kicks it away as Spidass flips back off it.

⏸ **Checkpoint 4:** web combat test.

### [x] T25 — Electric web (1) and concussive 360 (2)
**Read:** spidass-kit.md §6–7, §11; combat.md §10.
**Scope:** both abilities and their sections; `LightningBeam` and `Shockwave`; the dummy's electric overlay; the spin animation.

**Done when:**
- 1 zaps the dummy instantly and it crackles for the stun.
- 2 spins and blasts everything around Spidass outward.
- Both show cooldowns in the ability bar.

### [x] T26 — Spider drone (3)
**Read:** spidass-kit.md §8; movement-system.md §13.
**Scope:** dynamic priority anchors in `AnchorRegistry` and `selectAnchor`; the drone entity, ability and view; the recall.

**Tests:** a priority anchor in range and line of sight beats a better-scoring static anchor; it is skipped when out of range or blocked.

**Done when:**
- 3 launches a drone that drifts slowly, and RMB prefers it.
- Swinging from it is stable.
- Pressing 3 again calls it above you.

### [x] T27 — Web bomb (4)
**Read:** spidass-kit.md §9; combat.md §7, §10.
**Scope:** the bomb kind, the radial blast, the shard pattern, `ExplosionFlash`, the throw animation.

**Tests:** blast damage falls off with distance; shards are deterministic; the fuse explodes it in mid-air.

**Done when:** 4 lobs a bomb at the crosshair that bursts into webs and launches the dummy away from the centre.

_Deviations: shards pass through anyone the blast caught (a shard hit would replace the blast's launch); added shardLifetime and bombRadius._

_Changed after playtesting: the electric web is a web then a shock; the drone is flown while webbed to it and is taken only when nearby along the ground and under the crosshair; the bomb flies flat._

⏸ **Checkpoint 5:** everything in.

### [x] T28 — Combat feel checkpoint (gate)
User-driven, like T13.
- The user plays, tunes damage and knockback in the panel, and pastes exports to bake.
- Fix the reported bugs; add no new features.
- Draw calls and frame time stay in budget with every ability firing.

**Done when:** the user signs off. Next: phase 3 (`phase-3-roadmap.md`), then phase 1's T15 and T16.
