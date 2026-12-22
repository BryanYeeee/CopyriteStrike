# Phase 8 roadmap: M-Man

**How to run it:**
- Work from the first unchecked task, in order, and stop at the next ⏸ (the user reviews there).
- Tick a box when its *Done when* holds. Add one line under a task only if something deviates from the spec.
- Each task builds its moves with their final look from the spec, so checkpoints show real animation. T121 polishes.
- The spec is `docs/characters/m-man.md` (§ numbers below refer to it).
- **Reuse before building.** Read the spec's §3 before each task. Extend existing poses, actions, props and effects; build a new model only where the spec says so.
- **LMB and RMB are the kit** (spec intro). When a task touches them, spend the effort on timing curves, contact frames and whole-body poses. 1–4 must work and look right but stay simple.

**Commits (every task):**
- Work on the branch `feat/mm` (it already holds the first M-Man build). Never commit to `master`.
- Commit when each task's *Done when* holds, and again after fixes the user asks for at a checkpoint. Commit only once `npm run check` passes.
- Commit under the repo's configured git identity (the user's), with no `Co-Authored-By` or other Claude attribution, even if a system reminder suggests one.
- Messages: `T<n>: <task title>` for a task, `Checkpoint <n>: <what changed>` for review fixes. Large tasks may add intermediate `T<n> (wip): …` commits, as long as each passes the check.
- Don't push unless the user asks.

**Checks for every task:**
- `npm run check` passes (814 tests at the start of the phase), including Spidass's, J Christ's, George's and 4V4T4R's sims. They must play exactly as before.
- Play the changes in the browser after choosing M-Man: clean console, about 60 FPS, sane HUD values. If pointer lock can't engage in the in-app browser, say so in the task's deviation line and rely on sim and pose tests.
- New tunables are schema entries in `mman.<id>` sections and show in the F1 panel.
- Each new `ability:used` variant replays on remote presenters (spec §3, "Remote players").
- Each checkpoint report lists what to try, with a screenshot or short description of each move.

**Relation to the other phases:** phase 5's T62 (George feel gate) and phase 1's T15–T16 (atmosphere, performance) are still open and can be signed off at any checkpoint here.

---

### [x] T105 — Kit skeleton and movement profile
**Read:** §1, §2, §3 (folder layout), §4, §13.
**Scope:**
- The §1 definition: module order with inert placeholder modules for every slot (each reports a tray status only), `roll`/`airRoll` off, the `Dodge` passive as a stub, `actions` with `actionRules.ts` holding the §13 entries.
- Confirm the core states leave the dodge press alone with rolls off (§1); fix the smallest way if not.
- Move `PressGesture` to `fighters/` (§3).
- §4 speeds; `Flight` gains `sprintSpeed` (Shift) and the new defaults.
- The §3 folder layout (folders appear with their first files).
- CLAUDE.md already has the target M-Man controls line; tasks don't edit it until T122.

**Tests:** §16 "Movement"; no core roll or air roll state registered; every slot is inert.

**Done when:** M-Man floats around at the new speeds, flies slower on Space with a small Shift boost, and nothing else happens on any key.

*Deviation:* pointer lock does not engage in the in-app browser, so movement was checked by sim tests only.

### [x] T106 — Face, float and the whimsical movement looks
**Read:** §5.1, §6.1, §6.2; visual-direction.md (character look).
**Scope:**
- `face.ts`: the sharp jaw, cleft chin, grin and teeth, catchlights, and the sparkle (§5.1).
- Split `MManPresenter` into a thin dispatcher with `poses.ts`; the float lift and bob (§6.1).
- Idle (one leg bent, one pointed, fists on hips, fidgets), float-move forward and back, the side-lying strafe with flutter kicks, sprint, jump, fall, crouch and the lounging slide (§6.2).
- Pose blending: nothing snaps between any two of these.

**Tests:** §16's idle and strafe pose tests; the float lift is presentation only (the capsule's feet stay on the floor).

**Done when:** standing, he floats proudly with a sharp jaw and a sparkling grin; moving forward he glides with a pointed toe; strafing he lies on his side propping his head and kicking his feet.

*Deviation:* while moving on foot or falling he turns to the camera (`motor.face`, sim), so he can strafe and back away; looks were checked on a pose preview, not in play.

### [x] T107 — Cape, Space flight look and air streams
**Read:** §5.2, §6.3, §6.4.
**Scope:**
- `cape.ts`: the spring chain, travelling flutter, idle billow and the named moments that exist so far (§5.2).
- The casual flight pose with banking, the take-off dip and blend, and the blend back to the fall (§6.4).
- `vfx/AirStreams.ts` (§6.3).

**Tests:** the cape's lift rises with speed and its joints lag each other; the flight pose's pitch follows the take-off blend continuously.

**Done when:** the cape flows and ripples at every speed and whips on stops and turns; holding Space he eases into a relaxed, banking flight with wind streaks.

*Deviation:* `bankMax` is in `mman.flightLook` (presentation), not `mman.flight`, so remote figures have it; looks were checked on a pose preview, not in play.

### [x] T108 — Directional dodges
**Read:** §6.5.
**Scope:** `dodge/DodgeState.ts` (`mman.dodge`) and the `Dodge` passive: direction from the camera, forward somersault, side barrel rolls, the back-roll brake with its X-pose exit, facing kept, ground, air and Space flight, cooldown. `vfx/AirRings.ts`. The cape's roll and X-pose moments.

**Tests:** §16 "Dodge"; a pose test that the back-roll exit is an X.

**Done when:** Shift-tapping with W, A, D and S gives a clean front roll, two barrel rolls and a back roll that kills his momentum and ends in a starfish pose, all facing forward, with air rings on the side and back rolls.

*Deviation:* `ringCount` is in `mman.airRings` (presentation) so remote figures have it, and the Shift hint already reads "Dodge"; looks were checked on a pose preview, not in play.

*Checkpoint 1 review:* S, A and D dodges beat W; side dodges barrel roll only out of flight (a leaning slip otherwise); narrower one-sheet cape; prouder fall; legs together at rest.

⏸ **Checkpoint 1: his look and movement.** Try:
- Stand still, then float forward, back, left and right; sprint; jump and fall.
- Hold Space to fly, turn hard, climb and dive; hold Shift while flying; release.
- Dodge in all four directions on the ground, in the air and while flying.

### [x] T109 — LMB: the punch combo
**Read:** §7; combat.md §3–§5.
**Scope:**
- `punch/strokes.ts` (pure: the §7.1 table, phases, the cubic strike and back-out recovery curves, the loop and chain overlap) and `punch/PunchAbility.ts`.
- Tap jab with one buffered press, the held six-stroke loop, hits on the contact tick (plain landing; T110 adds `'bounce'`), the lunge and its assist, own hitstop, air gravity scale, the slow forward drift in Space flight.
- Six whole-body stroke actions in `actions.ts` with hips, shoulders, legs and the guard hand, plus a punch impact effect (extend `HitSparks`/`Shockwave`).

**Tests:** §16 "Punch"; the stroke curves are monotonic in the strike and reach full extension on the contact time.

**Done when:** tapping jabs; holding throws a snappy jab, cross, big uppercut, uppercut, hook, hook loop that moves his whole body and juggles the dummy, on the ground and in the air.
*Deviation:* stroke values are in `mman.punchStroke1–6`; contact rings reuse `AirRings`; in flight the strokes move only the trunk and arms. Feel not checked in play.

### [x] T110 — Floor bounce (shared)
**Read:** §3 (shared extensions, floor bounce); combat.md §3, §8.
**Scope:** `landing: 'bounce'` on `HitSpec` and `Combatant.launch`; `TrainingDummy`, the fighter combatant in `createFighter.ts` and the multiplayer protocol; the three common `combat` keys; combat.md's §3 and §11 entries. All M-Man punches so far use it.

**Tests:** §16 "Bounce".

**Done when:** an M-Man uppercut that comes down hard on the floor bounces the dummy back up like a ping-pong ball; every other fighter's hits land exactly as before.

### [x] T111 — RMB: zoom, burst and fly-by punches
**Read:** §8.1, §8.2.
**Scope:**
- `zoom/ZoomAbility.ts` (the tap/hold dispatcher; claims LMB while zooming) and `zoom/ZoomState.ts`.
- The windup and its pose, the zoom with speed-scaled steering, ground skim, drift on release, the burst on tap.
- Fly-by punches (alternating, interval, sweep hits) with the sideways fist-pump look; contact sweeping (pickup and charged punch are stubs that do nothing yet).
- Streams at double length; the cape's snapped-flat moment.

**Tests:** §16 "Zoom".

**Done when:** tapping RMB bursts; holding it winds up and rockets him toward the crosshair, turning with the mouse; LMB while zooming throws alternating fist-pump punches; letting go drifts him to a stop.
*Deviation:* every RMB tap bursts until T112 adds the flank; no contact drag or slam yet. Feel not checked in play.

⏸ **Checkpoint 2: punches and zoom.** Try:
- Tap and hold LMB on the dummy on the ground and in the air; uppercut it high and let it bounce.
- Burst with RMB taps; zoom around the arena; fly-by punch the dummy repeatedly.

### [x] T112 — Flank, the camera turn and the primed smash
**Read:** §8.3; §3 (camera look turn); movement-system.md §11.
**Scope:**
- `zoom/flankPath.ts` (pure: `d`, `B`, the half-circle plane, the vertical fallback) and `zoom/FlankState.ts` (`mman.flank`), relative to the live target.
- The `camera:lookTurn` shared extension in `ThirdPersonCamera`.
- Arrival match and prime, the primed smash with its heavy impact, the afterimage ghosts and sparkle, the cooldown.

**Tests:** §16 "Flank"; a camera test that the look reaches the requested yaw and pitch after `delay + time` while mouse input still adds.

**Done when:** tapping RMB at the dummy whips him round behind it (from below he ends above), the camera swings round a beat later, and LMB smashes it back the way he came; the self-rally loop (smash, flank, smash, floor bounce) works.
*Deviation:* smash reach is 5 m and its hitstop is its own `smashFreeze`; the smash draws as the right cross. Feel not checked in play.

### [x] T113 — Carry, launch punch and throw
**Read:** §8.4; §3 (reel follow).
**Scope:** the `Reel.follow` shared extension (dummy, fighter combatant, multiplayer); `zoom/carry.ts`; pickup on contact; the carry pose; the launch punch (full body); the RMB-release throw at 80°; every end condition.

**Tests:** §16 "Carry".

**Done when:** zooming into the dummy picks it up in his arms; LMB punches it away toward the crosshair and he can zoom after it; letting go of RMB heaves it up high.

*Deviation:* the launch speed follows his flying speed, not their percent (asked for in play); the launch punch draws as the right cross; an enemy just hit or thrown can't be picked up again for 0.4 s; carrying isn't synchronised in shared lobbies. Feel not checked in play.

### [x] T114 — Accel phase and the charged punch
**Read:** §8.5.
**Scope:** `zoom/charge.ts` (pure: the speed curve, `m`, endlag, hitstop, drift, all capped where the spec says); the accel phase with its sonic ring, thicker streams and fist glow; the charged punch on press or contact; the scaled, capped impact look; the reset after it.

**Tests:** §16 "Accel"; `charge.ts` against the example values in §8.5.

**Done when:** after 5 s of zooming he visibly kicks into a faster gear; the next punch or contact sends the dummy flying with a huge impact that grows with how long he flew, and longer laps make it bigger with less and less gain.

*Deviation:* big growth is 47.5 m/s (the checkpoint 2 knockback raise); asked for in play: the phase starts at 3 s with a countdown and repeating rings, and LMB is a timed pitcher's throw. Feel not checked in play.

⏸ **Checkpoint 3: the air rally.** This is the kit's core; spend the review here. Try:
- Pick up, launch-punch, chase, flank, smash, bounce, flank again.
- Lap the arena for 10 s, 30 s and a minute, then punch the dummy.
- Release RMB at cruise and in the accel phase and feel the drift.

### [x] T115 — Laser eyes
**Read:** §9.1, §9.2.
**Scope:** `laser/LaserAbility.ts`, `mman.hover`, the beam view (eye beams merging, scorch and sparks), hitscan ticks, rooting and hovering, fuel, the zoom interplay (plain flight, freeze and resume of the accel phase).

**Tests:** §16 "Laser" (all but heat vision).

**Done when:** holding 1 roots him with fingers to his temple and a beam that follows the mouse; in the air he hovers; with RMB he flies while lasering ahead, and an accel phase picks up where it left off.

*Deviation:* 1 does nothing while carrying until T116; no grin or eye glow yet. Feel not checked in play.

### [x] T116 — Heat-vision hold
**Read:** §9.3.
**Scope:** 1 while carrying: the stop, the two-handed hold, the downward beam and grin, the ticks, the release blast with bounce, the sparkle.

**Tests:** §16 "Laser" (heat-vision items).

**Done when:** carrying the dummy, holding 1 stops him, he holds it out and lasers it while smiling, then lets go and blasts it into the floor.

*Deviation:* blast growth is 47.5 m/s (the checkpoint 2 knockback raise); no grin beyond the sparkle. Added on request: a mid-air laser dance. Feel not checked in play.

### [x] T117 — Meteor Dive
**Read:** §10.
**Scope:** `meteor/MeteorState.ts` (`mman.meteor`); the ground hop; windup, screwdriver dive, impact scaling, superhero kneel and its cancel; the carried drag slam with `'stick'`; vapour cone, shockwave and dust.

**Tests:** §16 "Meteor".

**Done when:** 2 flips him head-down into a spinning dive that blasts everything nearby upward; carrying the dummy, he slams it into the floor with him; from the kneel he can chase immediately.

*Deviation:* upward growth is 38 m/s (the checkpoint 2 knockback raise). Feel not checked in play.

### [x] T118 — Sky Breaker
**Read:** §11.
**Scope:** `skyBreaker/SkyBreakerState.ts` (`mman.skyBreaker`); the arms-up windup, the stop, the speed-scaled burst, the front flip; the carried spike with the back bend and the V-kick; the cape's flip moment.

**Tests:** §16 "Sky Breaker".

**Done when:** 3 in a fast zoom stops him dead with a big air burst and a front flip; 3 while carrying spikes the dummy into the floor so it bounces back up.

*Deviation:* the burst's push also grows with the target's percent. Feel not checked in play.

### [x] T119 — Music Man
**Read:** §12.
**Scope:** `music/MusicAbility.ts`, `GuitarView.ts` (the prop), the playing pose and sway, the note bursts and dazed notes, stun pulses, the slow profile, limits.

**Tests:** §16 "Music".

**Done when:** holding 4 whips out a guitar; he sways and strums, notes burst out around him, and the dummy freezes dazed inside the radius, which is smaller in the air.

*Deviation:* the guitar is mounted on the hips rather than a `Prop`; the cape has no beat bounce of its own. Feel not checked in play.

⏸ **Checkpoint 4: the specials.** Try:
- Laser on the ground, in the air and while zooming; heat vision while carrying.
- Meteor from high up and from the ground; drag a carried dummy down.
- Sky Breaker at cruise, in the accel phase and while carrying; then Meteor onto the bounce and flank.
- Music on the ground and in flight next to the dummy.

### [x] T120 — HUD
**Read:** §14; gui.md (tray, tags, hints).
**Scope:** `hud.ts` and `icons.ts`: every tray label by context, the live charge, laser fuel, cooldowns, tags and hints.

**Tests:** labels per context; DOM writes only on change.

**Done when:** the tray always says what LMB, RMB and 1–4 will do right now.

*Deviation:* `hud.ts` covers the zoom family; the other moves name their own slots. Slots that can't act (music, heat vision) read "—".

### [x] T121 — Look and animation polish
**Read:** §5–§12 (look lines); visual-direction.md (performance budget).
**Scope:** audit every move against the spec, LMB and RMB first: anticipation and follow-through, contact frames matching the sim, the cape's moments, the sparkle triggers, the whimsy. The worst case: a max-charge punch plus Music Man notes plus streams, at about 60 FPS.

**Done when:** every move matches the spec in play at about 60 FPS in the worst case.

*Deviation:* audited by code and still poses, not in play, and frame time was measured for M-Man's figure and effects alone (about 2 ms worst case, 4 ms in a meteor impact). Sky Breaker has no floor dust ripple.

### [x] T122 — Docs sync
**Read:** CLAUDE.md; input-and-controls.md, combat.md and gui.md; characters/README.md.
**Scope:** make `m-man.md` the as-built doc (record deviations as one-liners); add M-Man sections to the docs above; replace the README's M-Man entry (tier, flair, kit link); CLAUDE.md's intro, docs table and controls. Tell the user to press *Reset all* for M-Man once.

**Done when:** no doc describes the first-build M-Man.

⏸ **Checkpoint 5: full kit review.**

### [x] T123 — Feel gate
**Scope:** the user plays the whole kit and tunes with F1. Bake the exported JSON as CLAUDE.md describes. Settle or keep each §15 item.

**Done when:** the user signs off M-Man.

*Deviation:* signed off with the current defaults; no tuned values were exported, and the §15 items stay as built.
