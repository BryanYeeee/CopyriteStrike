# Phase 6 roadmap: 4V4T4R rework

**How to run it:**
- Work from the first unchecked task, in order, and stop at the next ⏸ (the user reviews there).
- Tick a box when its *Done when* holds. Add one line under a task only if something deviates from the spec.
- Each task builds its moves with a first-pass look from the spec's §15, so checkpoints show real animation. T85 polishes.
- The spec is `docs/characters/4v4t4r.md` (§ numbers below refer to it).

**Commits (every task):**
- Work on the branch `phase-6-4v4t4r`; create it from `master` if it doesn't exist. Never commit to `master`.
- Commit when each task's *Done when* holds, and again after fixes the user asks for at a checkpoint. Commit only once `npm run check` passes.
- Commit under the repo's configured git identity (the user's), with no `Co-Authored-By` or other Claude attribution.
- Messages: `T<n>: <task title>` for a task, `Checkpoint <n>: <what changed>` for review fixes. Large tasks may add intermediate `T<n> (wip): …` commits, as long as each passes the check.
- Don't push unless the user asks.

**Checks for every task:**
- `npm run check` passes (580 tests at the start of the phase), including Spidass's, J Christ's and George's sims. All three must play exactly as before.
- Play the changes in the browser after choosing 4V4T4R: clean console, about 60 FPS, sane HUD values.
- New tunables are schema entries in `4v4t4r.<id>` sections and show in the F1 panel.
- Each checkpoint report lists what to try, with a screenshot or short description of each move.

**Relation to the other phases:** phase 5's T62 (George feel gate), phase 4's T47 (J Christ feel gate) and phase 1's T15–T16 (atmosphere, performance) are still open and can be signed off at any checkpoint here.

---

### [x] T63 — Re-slot and strip
*Deviation:* the Air section is `4v4t4r.airKit` (`4v4t4r.air` is already the shared Jumping section); `hold` sits in `elementMovement`; `water/`, `earth/` and `fire/` appear with their first files; the real-browser Ctrl+1 tab check is left to the user (synthetic keys confirm only that the page cancels the default).
**Read:** 4v4t4r.md §1, §2, §4, §12; architecture.md §4.
**Scope:**
- The new slot map, passives and module order (§1). New modules:
  - `AvatarStateAbility` (d4) and `StanceAbility` (d3): inert placeholders that only report their tray status.
  - `ElementMotion`: an empty passive for now.
  - `SoulSight`: a passive whose `revealsCombatants()` is always true.
- `ElementSelection` on d1: the Air → Water → Earth → Fire order, the backward step while the slide action is held (Ctrl+1, C+1), no variants, the live `castSpeed` factor read by the profile getters (§4), and the cancel and keep rules that already apply.
- Check in Chrome and Firefox that Ctrl+1 never switches browser tabs (§4).
- `PrimaryAbility`, `SecondaryAbility` and `TechniqueAbility` become dispatchers over the `ElementMove` interface. Every handler is inert ("—") except Air's glide on 2.
- Move `GlideState` to `air/`, with the faster §5.2 defaults. Create the §1 folder layout.
- Delete everything §2 marks deleted, with its tests and its tuning sections. Register `4v4t4r.elementMovement` (updated §5.1 keys) and `4v4t4r.air` (glide keys only so far).
- HUD: remove the metal theme and edge art. The tray shows the four new slots.

**Tests:** the cycle order both ways (slide held steps backward, from the ground and in the air); the profile changes on the press tick; a switch in the air leaves `airJumpsLeft` unchanged; 2 glides only in Air and a switch ends the glide; `revealsCombatants()` is true from spawn; removed section ids aren't registered.

**Done when:** she spawns in Air. 1 cycles the four elements with their run and sprint speeds, and Ctrl+1 cycles them backward. 2 glides faster than before. Soul outlines are always on. LMB and RMB do nothing yet. The other fighters play as before.

### [x] T64 — Air movement: jetpack, scooter ball, faster scooter
*Deviation:* shared `holdAirJumps` profile flag (Air keeps its air-jump count but never spends it; used by `AirState`, `AirRollState`), `CombatWorld.stunFor` for the ball's exact 0.4 s hitstun, a `ballStun` tunable, and sole jets drawn as wind coils (`energyJet` has only fire and lightning colours). Space in a glide now lights the jet instead of folding the wing.
**Read:** §5.1, §5.2, §15.2 (jet, scooter, scooter ball launch).
**Scope:**
- The §5.1 Air profile, with the scooter at 24 m/s.
- `4v4t4r.jet`, requested by `ElementMotion`, with its own fuel that refills only on landing. It consumes the jump press before `AirState` can spend an air jump.
- The scooter-ball projectile kind and `ballCooldown`.
- Superman pose, sole wind jets, leg spirals, and the scooter-ball launch push.

**Tests:** §18 Air movement items (tapped jump vs held jump, jet never spends `airJumpsLeft`, fuel empties, landing refills, the ball launches the dummy); 2 from the jet enters the glide.

**Done when:** a held jump flows into a controllable jet that runs out. Sprint-jumping sends the ball on to knock the dummy away. The jet reads as superman flight.

### [x] T65 — Fire movement: jumps and hover
*Deviation:* `fireJump` and `fireAirJump` landed with T63's profiles; braking without input is its own `hoverBrake` tunable.
**Read:** §5.1, §5.5, §15.5 (hover).
**Scope:**
- `fireJump` and `fireAirJump`, with the old rise-gravity overlay removed.
- `4v4t4r.hover`: the entry rules, the catch, the exact height lock, fast strafing and its own fuel.
- Crane pose, sole flames and fist trails.

**Tests:** hover holds Y to within 1 mm for 2 s; hovering at a jump's apex while Space stays held; a press with no air jump left hovers at once; fuel ends it; switching never refills either fuel; jetting as Air, then switching to Fire with Space still held, hovers at the top of the rise the jet left her with.

**Done when:** jet up as Air, press Ctrl+1, hold Space as Fire, and she hovers there and strafes fast.

### [x] T66 — Martial-arts idle and run
**Read:** §5.2–5.5 (run notes), §15.1–15.5 (idle and run entries).
**Scope:**
- Idle stances for all four elements (bagua guard, wuji, horse stance, boxer's guard), blending over 0.25 s on a switch.
- Run styles: Air's bounding with bagua palms, Water's soft tai chi walk, Earth's nanquan cross-body swing with the torso turn, Fire's boxer's lean.
- Sprint looks stay as built.

**Tests:** pose tests in the style of the existing `*Presentation.test.ts`: Earth's torso yaw changes sign with the stride and the opposite arm crosses the midline; each idle differs from the others in its key joints.

**Done when:** each element is recognisable standing and running from the chase camera.

*Checkpoint 1 changes:* the scooter jump backflips her away from the ball; bigger ball and scooter; one downward jet; jet fuel 2.55 s; hover is unlimited (so the hover-fuel items in T84 and the tests no longer apply).

⏸ **Checkpoint 1: movement and the feel of each element.** Try:
- Cycle the elements both ways (1 and Ctrl+1) while standing, running and sliding.
- Sprint-jump as Air into the dummy, then hold Space to jet and press 2 to glide.
- Jet high, switch to Fire, hover and strafe.
- Water slide, switch, then slide-jump as Fire or Air.
- Watch Earth's run from the side.

### [x] T67 — Fire punches and clap ring
**Read:** §9.1, §9.2, §14, §15.5 (idle, punch, clap).
**Scope:**
- `4v4t4r.fire` tuning (attack part).
- `PunchMove`: alternating hands and origins, a hold repeat, and burn.
- `ClapMove`: the windup, an expanding band that hits each target once, and the shared cooldown.
- An `actionRules.ts` skeleton.
- Jab, cross and clap animations, and the ring VFX.

**Tests:** origins alternate L and R; 5 punches per second held; burn applied and refreshed; the ring hits a target at 6 m once and misses one at 8 m; the cooldown.

**Done when:** held LMB is a fast jab-cross stream of fireballs. RMB claps out a fire ring that throws the dummy.

*Deviation:* the clap cooldown starts when the ring leaves her hands, so a switch or hit during the windup spends nothing. The ring reuses `vfx/elementCurtain.ts`.

### [x] T68 — Fire dive
**Read:** §9.3, §14, §15.5 (fire dive).
**Scope:**
- `4v4t4r.fireDive`: hang, dive and kneel.
- The height gate (the clap below `diveMinHeight`), the core pop, the slam ring and the shared cooldown from impact.
- `busy`, and 1 ignored during the dive.
- Hang, dive and kneel animations, the up-jet and the slam VFX.

**Tests:** RMB at 1 m claps and at 3 m dives; the core pops a dummy under the impact; the ring reaches 10 m; no input during the kneel; 1 is dropped during the dive; hover → RMB dives.

**Done when:** RMB in the air shoots fire up, drops her like a stone and lands in a kneel with a big ring.

### [x] T69 — Lightning strike
**Read:** §9.4, §15.5 (lightning strike).
**Scope:**
- The Fire handler for 2: the windup with `castSpeed`, the aim freezing at release, the lingering thin sweep, the cooldown, and the cancel on switch.
- A wall-detonation call site that does nothing until T76.
- Sword-hand animation, arm arcs and the re-branching beam.

**Tests:** the linger hits a dummy that walks into the line and misses one 0.5 m beside it; a switch in the windup costs no cooldown; the strike stops at the first solid.

**Done when:** the strike is slow to start, long, thin, hard to land on the circling dummy and easy on a still one.

*Deviation:* the beam re-branches every 0.05 s with the shared `vfx/bolt` jitter (render only), not a deterministic noise seed.

⏸ **Checkpoint 2: the Fire kit.** Try:
- Hover and punch.
- Clap at close range.
- Jump and dive onto the dummy.
- Lightning on the circling dummy, then on a still one (F1 → circle radius 0).

### [x] T70 — Waves
**Read:** §7.1, §15.3 (idle, wave), §15.7.
**Scope:**
- `4v4t4r.water` tuning.
- The `Waves` store (pure sim: travel, ground hugging, flowing down drops, stopping at walls, standing, draining, recycling) and `WaveMove` (tap and hold).
- The oriented-box hit test.
- The instanced wedge view, the push animation and the cloud-hands hold animation.

**Tests:** travel about 14 m on flat ground; flows down a 2 m step; stops at a wall; each wave hits each enemy once; the 7th recycles the oldest; the hold interval.

**Done when:** waves roll out as low ramps, push and slow the dummy, stand, and drain.

### [x] T71 — Freeze, thaw and ice ramps
**Read:** §7.2, §3 (`TemporaryHull`, `groundCollider`), §15.3 (freeze, ice, thaw).
**Scope:**
- The shared `TemporaryHull` and `MotorSnapshot.groundCollider`.
- `FreezeMove`: the frost front, ice wedges and their lifecycle, thaw, and encase.
- Ice friction in every element (profile getters read an `onIce` flag from `ElementMotion`) and the lip launch in `ElementMotion`.
- Freeze, ice and thaw VFX.

**Tests:** freeze makes solid wedges and thaw removes them; a sprint up a ramp leaves the lip with the boost; a walk off its side gets no boost; friction changes only on ice; an enemy inside a freezing wave is rooted; ice melts after `iceLife`.

*Deviation:* the ice friction flag and lip launch live in `water/WaterField.ts` beside the waves, not in `ElementMotion`.

*Checkpoint 3 changes:* waves are taller and grow while LMB is held, airborne LMB lobs a splashing water ball, the ice lip throws harder with size, the pin lasts 1 s and shows motes instead of strands.

**Done when:** wave, freeze, then sprint or slide up the ice to launch high. RMB again turns it back to water.

### [x] T72 — Bloodbend
**Read:** §7.3, §3 (`grounded`, `Reel.hold`, `landing: 'stick'`, `combat:slammed`), §15.3 (Bloodbend).
**Scope:**
- The four shared extensions, for both the dummy and a motor-driven target.
- The Water handler for 2: targeting with assist, the cast, the lift and pin, the follow-up slam, the direct slam, and the cooldown.
- Strand, wrap, flash and dust VFX, and the cast and slam poses.

**Tests:**
- Shared: a pinned target takes percent but doesn't move; only the owner clears the pin; a stick landing doesn't bounce and stays downed for its hitstun.
- Kit: the lift height under a low ceiling; the follow-up slam costs no extra cooldown; no target means no cooldown; Spidass's reel still pops as before.

**Done when:** 2 lifts the dummy 6 m and holds it 2 s; 2 again slams it flat in dust; it stays down.

⏸ **Checkpoint 3: the Water kit and the first chains.** Try:
- Waves on the circling dummy.
- Waves → freeze → sprint up the ice.
- §13 chain 1: lift → switch twice → lightning on the pinned dummy.
- §13 chain 2: slam → switch → jump → fire dive.

### [x] T73 — The wall store and raising walls
**Read:** §8.1, §8.2, §3 (`TemporaryBox` changes), §15.4 (idle, raise).
**Scope:**
- `4v4t4r.earth` tuning and the shared `TemporaryBox` changes.
- `Walls` (four slots, phases, health, generations, crumble).
- `RaiseMove`: the windup, ground placement, the rise, launching characters in the footprint, the self-lift, refusals, and the oldest sinking.
- `WallView`: earth finish only, the new size, rise dust and crumble chunks.
- The stomp animation.

**Tests:** placement on the ground under the aim, including when aiming at a building face; the 5th sinks the oldest; a rise launches a dummy standing there; overlap with the world refuses with no slot used; a wall under her feet lifts her; respawn clears the walls.

*Deviation:* wall edits happen at once rather than through `queueEdit`; an enemy in the footprint is nudged out to the nearer face; she rides the top of a wall raised under her; no ground crack or camera shake yet.

**Done when:** LMB stomps up tall walls where she aims, up to four. Raising one under the dummy pops it up.

### [x] T74 — Wall launch
**Read:** §8.3, §15.4 (wall launch).
**Scope:**
- The Earth RMB tap: the target with assist, windup, lift, swept flight along the spawn facing, contact damage once, and crumbling.
- The alternating spin hook kick and horse-to-bow punch, with only the kick in the air.

**Tests:** the flight follows the spawn facing even from the wall's other side; contact damages once and crumbles; a solid crumbles it; timeout; no wall aimed means nothing happens.

**Done when:** tapping RMB at a wall kicks or punches it into flight; it lifts first, never slides, and crumbles on the dummy.

### [x] T75 — Pull, carry and throw
**Read:** §8.4, §4 (switch drops), §14, §15.4 (pull, carry, throw).
**Scope:**
- Hold RMB: the wiggle, the non-solid pull path, the flat carry, `castSpeed`, the throw with late gravity, releasing mid-pull, and the drop on switch.
- `setRotation`. The `wallCarry` gate rule.
- Pull, carry and throw animations.

**Tests:** pull → carry → throw hits once; releasing mid-pull throws on arrival; a switch drops and crumbles it and frees the slot; the carried slab blocks neither aim nor camera.

**Done when:** she pulls a wall overhead with both hands, walks with it, and throws it.

### [x] T76 — Detonation
**Read:** §8.5, §3 (`damageCover` hit info), §15.4 (detonation).
**Scope:**
- The shared `damageCover` hit info.
- Fire kinds and the lightning strike detonate walls. The clap and slam rings detonate behind `ringsDetonate` (a bool tunable, default on).
- The blast, the fixed-pattern flaming rocks, and the VFX.

**Tests:** a fire punch on a standing, flying or thrown wall detonates it; a non-fire shot only chips it; rocks spare her; the blast is line-tested; lightning detonates; `ringsDetonate` off leaves walls standing.

*Deviation:* only punch fireballs exist among the fire shot kinds so far; flaming rocks do not set off other walls; no orange pre-burst glow.

**Done when:** punching or striking a wall makes it burst into flaming rocks.

⏸ **Checkpoint 4: the Earth kit and its Fire chains.** Try:
- Five raises.
- A raise under the dummy.
- A launch, and a carry-and-throw.
- §13 chain 4: Earth→Fire, punch a wall next to the dummy.
- §13 chain 5: launch a wall and fireball it mid-flight.
- §13 chain 6: raise a wall under the dummy, then punch the wall.
- §13 chain 12: the wall elevator into a fire dive.

### [x] T77 — Wind slash
**Read:** §6.1, §15.2 (idle, wind slash).
**Scope:**
- `SlashMove`: alternating diagonals with a reset, the hold repeat, the blade kind, and the X-cut.
- Palm-change animation with footwork, the blade VFX and the X trail.

**Tests:** diagonals alternate and reset after 1 s; both diagonals within `xWindow` pop the target; one doesn't.

*Deviation:* the palm change stays on the upper body (no foot pivot); the X trail is each cut leaving a fading crescent.

**Done when:** held LMB draws X after X in the air; two quick slashes on the dummy pop it up.

### [x] T78 — Inhale and windbox
**Read:** §6.2, §15.2 (inhale, windbox).
**Scope:**
- `InhaleMove`: the charge, `castSpeed`, the pull, and a windbox that scales with charge.
- Inhale, double palm push and windbox VFX.

**Tests:** a tap fires the smallest box; a full charge fires the biggest; the pull stops at `inhalePull` and needs a clear line; a switch cancels the inhale.

*Deviation:* `inhaleCone` is the full angle of the cone.

**Done when:** holding RMB draws wind (and the dummy) in, and release fires a cube that scales with the charge.

*Checkpoint 5 changes:* the wall kick is a jumping wheel kick; holding LMB on a wall stacks it; launched and thrown walls burst harder; wind blades are boomerangs; the windbox is a cone of steam instead of a projectile.

⏸ **Checkpoint 5: the base kit in every element.** Try §13 chains 3 (jet → lift → slam → dive), 7 (X-cut → slam) and 8 (ice ramp → jet or glide), then free play between all four elements.

### [x] T79 — Stances, the Air aura and Earth armour
**Read:** §10.1–10.3, §15.2 (aura), §15.4 (armour).
**Scope:**
- `4v4t4r.stance` tuning.
- `StanceAbility`: cast, timer, cooldown, one at a time, survives switches, ends on respawn.
- The Air multipliers and the Earth fall and landing impact, through the profile getters and `movement:landed`.
- The aura VFX and the armour rig parts.

**Tests:** a stance survives a full cycle; a second cast replaces the first; Air's jet fuel scales; Earth's impact scales with landing speed and stacks with the dive ring.

**Done when:** 3 as Air makes her floaty for 8 s in every element; 3 as Earth makes her drop hard and land with a slam.

### [x] T80 — Tide ring, smoke and the soul fill
**Read:** §10.5, §12, §3 (owner-exempt blockers, `revealFill`), §15.3 (ring wave, ice storm, tide ring), §15.5 (smoke).
**Scope:**
- The tide ring's proximity damage, ring waves and the ice storm.
- The `Smoke` store with owner-exempt sight blockers. Smoke punches and smoke rings.
- `revealFill` and the outline compositing after transparent VFX.

**Tests:** proximity ticks only inside the ring; ring waves hit once per target; the ice storm cooldown; a smoke blocker blocks a viewer that isn't its owner and never its owner; `revealFill` is true inside and behind smoke; lightning is unchanged.

**Done when:** as Water with the stance, LMB rings out and RMB fires a shard storm. As Fire with the Water stance, punches and claps fill the arena with smoke, and the dummy shows filled red inside it.

### [x] T81 — Fire halo and its cross-element moves
**Read:** §10.4, §10.6, §15.2 (flamethrower, mouth fireball), §15.5 (big punch, halo).
**Scope:**
- The halo: following her, contact burn, and regrowing.
- Charged big fireballs, and rings launched from the halo.
- The Air flamethrower and mouth fireball. Steam waves. Water RMB disabled ("Melted").

**Tests:** every Fire-stance cell of the §10.6 matrix; the halo regrows after a ring and after a mouth fireball; freeze does nothing with the halo up.

**Done when:** every cell of the §10.6 matrix plays as written.

⏸ **Checkpoint 6: stances and the interaction matrix.** Try every §10.6 cell, then §13 chains 9, 10 and 13.

### [x] T82 — Avatar State mechanics
**Read:** §11, §14, §4.
**Scope:**
- `AvatarStateAbility`: the claims, disabling 1–3, pausing stance effects, the timer, cooldown, end burst and early end.
- `4v4t4r.avatarFlight`, with the return to flight after a launch.
- `AvatarRings` ammo, the three volley kinds and rebuild.
- Placeholder visuals: three rings of plain blocks around a sphere.

**Tests:** 1–3 do nothing; flight up, down and level; 12 segments last 4 s of volleys; rebuild only when empty and only while held; a fresh press is needed to fire after a rebuild; the end burst pushes without damage; respawn ends it.

**Done when:** 4 lifts her into 20 s of free flight; LMB empties the rings in about 4 s; holding LMB rebuilds them.

### [x] T83 — Avatar State presentation
**Read:** §15.6.
**Scope:** the eyes, the rise, the air ball, the X rings and the fire ring with segment gaps, the flight pose, the volley and rebuild animations, and the end.

**Tests:** presentation only (pose and visibility checks in the style of the existing tests).

**Done when:** Avatar State looks like §15.6 from the chase camera and holds about 60 FPS while firing.

⏸ **Checkpoint 7: Avatar State.**

### [x] T84 — HUD
**Read:** §16; gui.md (themes, tray, keyboard view); §3 (`jumpMeter`).
**Scope:**
- The `avatar-state` theme. Tray rows and badges. Mouse captions for every element, stance and Avatar State. Progress meters.
- The shared Space-key meter. An icon for every move in §16.

**Tests:** the `jumpMeter` contract; captions for each element and stance; the badge during Avatar State; DOM writes only on change.

**Done when:** at a glance, the HUD shows her element, the stance and its element, cooldowns, fuel, charges and wall count, through every switch.

### [x] T85 — Look and animation polish
**Read:** §15 (all); visual-direction.md (performance budget).
**Scope:**
- Audit every move against §15: contact frames match windups, the martial-arts shapes read, the palette, and blocky stepping.
- Particle caps, and the frame rate with Avatar State, four walls, waves and smoke at once.

**Done when:** every §15 entry matches in play, at about 60 FPS in that worst case.

### [x] T86 — Docs sync
**Read:** CLAUDE.md; input-and-controls.md, combat.md and gui.md (their 4V4T4R sections); characters/README.md.
**Scope:**
- Rewrite those sections for the built kit. Remove "target" wording from CLAUDE.md's 4V4T4R controls.
- Add Ctrl+1 (the reverse cycle) to input-and-controls.md's browser quirks, with what T63 found.
- Record deviations as one-liners in the spec.
- Tell the user to press *Reset all* for 4V4T4R once.

**Done when:** no doc describes the first kit, except the superseded plan.

⏸ **Checkpoint 8: full kit review.**

### [x] T87 — Feel gate
*Signed off by the user. No F1 export to bake: the defaults stand, and the §19 items are kept as built.*
**Scope:** the user plays every §13 chain and tunes with F1. Bake the exported JSON as CLAUDE.md describes. Settle or keep each §19 item.

**Done when:** the user signs off the rework.
