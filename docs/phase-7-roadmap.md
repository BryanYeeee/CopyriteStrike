# Phase 7 roadmap: J Christ rework

**How to run it:**
- Work from the first unchecked task, in order, and stop at the next ⏸ (the user reviews there).
- Tick a box when its *Done when* holds. Add one line under a task only if something deviates from the spec.
- Each task builds its moves with their final look from the spec, so checkpoints show real animation. T102 polishes.
- The spec is `docs/characters/j-christ.md` (§ numbers below refer to it). It's a delta: `docs/characters/j-christ.md` describes everything it doesn't change.
- **Reuse before building.** Read the spec's §3 table before each task. Extend the existing pose, action, prop and effect files; build a new model only where the spec says so.

**Commits (every task):**
- Work on the branch `refactor/jc` (it already holds the start of this rework). Never commit to `master`.
- Commit when each task's *Done when* holds, and again after fixes the user asks for at a checkpoint. Commit only once `npm run check` passes.
- Commit under the repo's configured git identity (the user's), with no `Co-Authored-By` or other Claude attribution.
- Messages: `T<n>: <task title>` for a task, `Checkpoint <n>: <what changed>` for review fixes. Large tasks may add intermediate `T<n> (wip): …` commits, as long as each passes the check.
- Don't push unless the user asks.

**Checks for every task:**
- `npm run check` passes (678 tests at the start of the phase), including Spidass's, George's and 4V4T4R's sims. They must play exactly as before.
- Play the changes in the browser after choosing J Christ: clean console, about 60 FPS, sane HUD values.
- New tunables are schema entries in `jchrist.<id>` sections and show in the F1 panel.
- Each new `ability:used` variant replays on remote presenters (spec §3, "Remote players").
- Each checkpoint report lists what to try, with a screenshot or short description of each move.

**Relation to the other phases:** phase 4's T47 (J Christ feel gate) is replaced by T104. Phase 5's T62 (George feel gate) and phase 1's T15–T16 (atmosphere, performance) are still open and can be signed off at any checkpoint here.

---

### [x] T88 — Re-slot and sword-mode keys
**Read:** §1, §9.1, §9.2 (size only), §10; characters/j-christ.md §1, §3, §8.
**Scope:**
- Swap the slots: Surf on `d1`, Ascend on `d4`, with the §1 module order. Section labels "Surf Mode (1)" and "Ascend and sword (4)"; ids unchanged.
- While the sword is drawn, `AscendAbility` claims `d1` and `d3` every tick and routes them to inert handlers for the Throw/Slam and the Pound (they only report their tray status). 4 stows.
- The `swordSpecial` and `toggle` gate entries (unused until their tasks).
- `swordScale` 1.5 in a new `jchrist.sword` section; `swordReach` 5.5.
- Update CLAUDE.md's J Christ controls line for the swap.

**Tests:** §13 "Slots"; the sword's reach test uses the new default.

**Done when:** 1 surfs, 4 draws a visibly bigger sword, 4 again stows; with the sword out, 1 and 3 do nothing yet and never surf or breakdance.

_Deviation: `swordScale` fattens the blade, guard and grip around the reach-derived length (reach 5.5 sets the length; scale 1.5 sets the width), so the sword is not 1.5× longer on top of the new reach. `swordSection` is also registered for remote presenters._

### [x] T89 — Prayer idle, the nimbus run and wings
**Read:** §3 (files near the limit), §4.
**Scope:**
- Move the cloud and aura wiring out of `JChristPresenter` into `vfx/CloudRide.ts` first; share the `CloudEffect` puff geometry and material.
- Prayer idle and crouch (§4.1), with the flask on the hip.
- The nimbus ride, halo and welcoming arms for run and sprint (§4.2), with `jchrist.cloudRide`.
- `vfx/Wings.ts` and the wing flap on the cloud jump (§4.3), with `jchrist.wings`.

**Tests:** pose tests (palms meet in prayer; welcoming arms near horizontal); the ride lift is 0 below `rideMinSpeed` and in slide, roll, surf and sword moves; the wings play only on an air jump that isn't a surf trick.

**Done when:** standing, he prays; running, he glides on a little cloud with a halo and open arms; his double jump spreads and flaps wings over the cloud.

_Deviation: the loose feathers and halo are world-space objects on the scene group, and the prayer props use the chest socket at fixed offsets (no hip socket exists). The play-test in the in-app browser was not possible (pointer lock never engages there); the look is checked by pose tests only._

### [x] T90 — Bottles, fountains and the Water to Wine toss
**Read:** §5, §10.
**Scope:**
- The gold holy-water bottle with its cross and the Bordeaux wine bottle (`LatheGeometry`).
- The fountain splash and puddle on `Splash.ts`, the cylinder hit and `fountainLaunchAngle`, the new flask keys.
- The toss, clap and catch action with the free-`Prop` path and the model swap at the clap; the `toggle` gate entry; the clap-only case.

**Tests:** §13 "Flask".

**Done when:** RMB throws a gold bottle that bursts into a tall cyan fountain, or a wine bottle into a dark one; 2 tosses the bottle, claps it into the other kind and catches it.

_Deviation: `toggleAnimTime` now blocks a flask throw for 0.6 s after 2, so two existing flask tests wait 0.8 s after toggling. The toss is skipped (model swaps silently) with the sword out or while surfing. Bursts pool is 12 (40 droplets each) so held RMB never cuts a fountain short. Not play-tested in the browser (no pointer lock in the in-app pane)._

⏸ **Checkpoint 1: his look and the flasks.** Try:
- Stand, crouch, run and sprint in a loop; double jump on the ground and from a run.
- Throw both bottles at the dummy on the ground and when it's airborne above the burst.
- Press 2 standing, running, in the air and right after a throw.

### [x] T91 — The loop throw
**Read:** §6.1, §6.3, §6.4; characters/j-christ.md §6.
**Scope:**
- The launch to the right, the circular path in the aim plane, the derived outward time; remove `bookCurve` and `bookOutTime`.
- Floor and ceiling skimming, the dead stop at walls, `bookRestartTime`.
- The long shape (`bookLength`) and the disc hit area; the new size defaults.

**Tests:** §13 "Book" (loop, skim and wall items).

**Done when:** a tap throws a huge, long book out to his right in a circle whose far point is where he aims, aimed level, up or down; it slides along the floor and stops dead at walls, never bouncing.
*Deviation: held LMB already stops the loop at its far point (§6.2's rule), so the old hold and Breakdance tests still mean something; `bookHoverRadius` is gone with the disc (`bookHoverRehit` went in T92). Not play-tested.*

### [x] T92 — The hovering book: platform, blessing and wine
**Read:** §6.2–6.4.
**Scope:**
- Hold to stop at the far point; the slower hover spin; hits per half turn.
- The `TemporaryBox` platform: `fits`, re-placing on growth, removal.
- Flasks against the disc; holy blessing growth with its cap, wine spin with its cap; resets on catch and respawn.

**Tests:** §13 "Book" (hover, platform and flask items).

**Done when:** he holds the book out, jumps onto it and stands there; holy water makes it grow to a giant sweeping blade, wine makes it spin faster.

### [x] T93 — Breakdance: the windmill, the air spin and the sweep
**Read:** §7, §10.
**Scope:**
- The windmill cycle (§7.1), the book against his chest.
- The air phase with the T-pose spin and the continuous angle into the ground windmill (§7.2).
- More pages, pages from the hovering book by its spin, page size by blessing, and the arc sweep (§7.3).

**Tests:** §13 "Breakdance"; a pose test that the body roll follows the spin angle.

**Done when:** 3 is a real windmill that sprays pages and hits anyone near him; 3 in the air spins him in a T-pose down into the windmill; a blessed, wine-spun book sprays big pages fast.
*Deviation: pages from the book are their own kind (`pageBook`, sized by its blessing; `page` is from him); the sweep reports as `jchrist.breakdance`; the presenter gets the sim's spin angle through `WindmillHost` (remote players fall back to time); the roll is the rig's `spin` set from `windmillAttitude`, and the windmill poses live in `breakdance/windmillPoses.ts`. The arm and leg shapes of the cycle are a first pass and not play-tested.*

⏸ **Checkpoint 2: book, flasks and Breakdance together.** Try:
- Loop throws in open space and near walls and stairs.
- Hold the book out, stand on it, bless it with holy water many times, spin it with wine.
- Breakdance next to the dummy, from a jump, and with the book hovering over the dummy.

### [x] T94 — Surf Mode upgrades
**Read:** §8; characters/j-christ.md §10.
**Scope:** the bigger board, the holy ring, the surf stance in the air, the sprint-jump backflip.

**Tests:** the board scale follows the morph; airborne poses while riding use the stance; the backflip plays only on a sprinting ground jump and ends on the deck.

**Done when:** on 1, a bigger board with a holy ring on the tricks; no arm-up pose when he falls; a sprint jump backflips over the board.
*Deviation: `props.boardMorph` was only ever set to 0 or null, so the board never actually morphed; T94 now drives it 0→1 through the mount flip and 1→0 on dismount (the board scale and the ring both depend on it). The ring fires at the heavenly 360 and when the mount lands. Not play-tested.*

### [x] T95 — Sword mode: profile, carry, charge and orbs
**Read:** §9.2, §9.3, §9.9.
**Scope:**
- `swordSet` on draw and off on stow and respawn; the new Ascend rise values.
- The two-handed sprint carry (`CARRY`).
- The air charge pose and `airCharge`; the sprint-jump boost and the orbs with their lifetime rules; the CHARGED tag.

**Tests:** §13 "Sword" (profile and orb items); `airCharge` fills over `slamChargeTime` and resets on landing.

**Done when:** with the sword, he sprints dragging it heavily behind him; his jumps go high enough to hold the overhead charge; a sprint jump surrounds him with orbs that vanish when he lands.

*Deviation:* the carry's occasional tip sparks are not built. With the §9.9 values a drawn Ascend now rises about 40 m and takes about 5.5 s to land (tests wait 8 s after drawing).

### [x] T96 — The heavy combo and the slam line
**Read:** §9.4.
**Scope:** the held loop and its ramp; the three exaggerated strokes; the grounded stroke-3 impact and the slam line with its VFX.

**Tests:** §13 "Sword" (combo and slam-line items).

**Done when:** holding LMB chains heavy chops that speed up; each third stroke slams the ground and sends a gold line straight ahead that launches the dummy.

⏸ **Checkpoint 3: sword feel.** Try: draw with 4, sprint, sprint-jump for orbs, hold LMB on the dummy, chop in the air.

*Deviation:* the slam line is a fighter-local sim entity (`ascend/SlamLine.ts`, like the book), not a pooled projectile kind: a projectile ends on its first hit, and the line must run on through every target. Camera shake on the slam is not added (the existing hitstop applies). A rise under 0.7 m is climbed; higher stops the line.

### [x] T97 — Spinning top and air flips
**Read:** §9.5.
**Scope:** the ground top with its cloud, wobble, `spinSet` and ramp; the air flips with the vertical hit; the axis blend both ways; orbs kept.

**Tests:** §13 "Sword" (top and flip items); the axis blend is continuous (no jump in the rig's angle).

**Done when:** holding RMB spins him like a top that slides fast and faster; jumping turns it smoothly into front flips, and landing turns it back.

*Deviation:* the whole spin, top and flips, uses one `spinSet` (the flips' gravity scale lives in it); the body turn is a quaternion on the rig root (the presenter now sets all three root Euler angles each frame), with the flip pivoting about his middle.

### [x] T98 — Holy Slam
**Read:** §9.6.
**Scope:** `jchrist.swordSlam` (hang, dive, impact, kneel); charge and orb scaling; the impact VFX; replace the inert air-1 handler.

**Tests:** §13 "Sword" (slam items); one per airtime; it ends Ascend's rise.

**Done when:** 1 in the air drives him into the ground in a kneel with a huge ring; charged and orbed slams hit visibly harder and wider.

*Deviation:* no camera shake (the existing hitstop applies). The dive's light trail is a cone above him, not a particle stream.

### [x] T99 — Sword Throw and superman dive
**Read:** §9.7.
**Scope:** `ascend/ThrownSword.ts`; `jchrist.swordDive`; the catch; both failsafes; the cooldown; replace the inert ground-1 handler.

**Tests:** §13 "Sword" (throw-dive items).

**Done when:** 1 on the ground spears the sword ahead and he superman-dives after it and catches it, hitting everything on the way.

*Deviation:* the wall failsafe is only reachable sideways (the sword stops at a wall, so a head-on dive catches it there); it is covered by the shared recall path and the timeout test. The sword snaps into his hands on the catch (no blend).

### [x] T100 — Toss and Pound
**Read:** §9.8.
**Scope:** `jchrist.swordPound` (windup, toss and jump, catch at the apex, pound, ring, land); the air version; orbs; replace the inert 3 handler.

**Tests:** §13 "Sword" (pound items).

**Done when:** 3 throws the sword up and forward, he leaps far after it, catches it mid-air and pounds straight down with a short halo ring; in the air the same without the windup.

*Deviation:* the windup reuses the throw's javelin pose and the gather body pose (no separate low-behind-him crouch). The halo ring's look is the shared slam-impact ring effect at a smaller strength.

⏸ **Checkpoint 4: the full sword kit.** Try: sprint jump → RMB flips → 1 slam with orbs; 1 throw-dive across the arena; 3 on the ground and in the air; 4 to stow.

### [x] T101 — HUD
**Read:** §12; gui.md (tray, tags, hints).
**Scope:** the swapped tray, the sword-mode labels and icons for 1, 3 and 4, the combo speed, the book's blessing label and tint, the new tags and hints.

**Tests:** labels per context; DOM writes only on change.

**Done when:** the tray always says what 1, 3, 4, LMB and RMB will do right now.

_Deviations: 3 reads "Toss" and its tag is TOSS (the pound was removed at Checkpoint 4); RMB reads "Spin"/"Flip" by context; the book's burgundy tint uses the wine tint; the air-spin Shift/Ctrl "Locked" hint is not shown (hints come from movement states only)._

### [x] T102 — Look and animation polish
**Read:** §11; visual-direction.md (performance budget).
**Scope:** audit every move against the spec: anticipation and follow-through on the sword, contact frames matching the sim, the identity rules (no cross in a ring). The worst case: a max-size spinning book spraying pages plus two fountains, at about 60 FPS.

**Done when:** every §11 entry matches in play, at about 60 FPS in the worst case.

_Deviation: signed off by the user in play at Checkpoint 5 (no FPS capture was taken). `SwordView.ts` (~420 lines), `AscendAbility.ts` (~370) and `JChristPresenter.ts` (~335) stay over the 300-line guideline._

### [x] T103 — Docs sync
**Read:** CLAUDE.md; input-and-controls.md, combat.md and gui.md (their J Christ sections); characters/README.md.
**Scope:**
- Merge `docs/characters/j-christ.md` into `docs/characters/j-christ.md` as the single as-built doc; delete the old file and update every reference to it (CLAUDE.md's docs table first).
- Rewrite the J Christ sections of the docs above and CLAUDE.md's controls for the built kit.
- Record deviations as one-liners in the spec. Tell the user to press *Reset all* for J Christ once.

**Done when:** no doc describes the pre-phase-7 kit.

_Deviation: Part II of `j-christ.md` keeps the old kit doc's shared-systems sections verbatim (its internal § numbers are the old ones, offset by 13); the old Surf/Book/Flask sections were dropped because Part I supersedes them. Users should press *Reset all* for J Christ once (the sword tuning keys changed)._

⏸ **Checkpoint 5: full kit review.**

### [x] T104 — Feel gate
**Scope:** the user plays the whole kit and tunes with F1. Bake the exported JSON as CLAUDE.md describes. Settle or keep each §14 item. This also closes phase 4's T47.

**Done when:** the user signs off the rework.

_Signed off at Checkpoint 5. No exported tuning JSON was supplied, so nothing was baked; every §14 item stays as written. This closes phase 4's T47._
