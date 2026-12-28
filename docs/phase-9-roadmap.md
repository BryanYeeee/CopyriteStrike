# Phase 9 roadmap: F&J

**How to run it:**
- Work from the first unchecked task, in order, and stop at the next ⏸ (the user reviews there).
- Tick a box when its *Done when* holds. Add one line under a task only if something deviates from the spec.
- Each task builds its moves with their final look from the spec, so checkpoints show real animation. T144 polishes.
- The spec is `docs/characters/f-and-j.md` (§ numbers below refer to it).
- **Reuse before building.** Read the spec's §2 and §3 before each task. The first build of F&J is already in `fighters/fnj/`: extend it, move it, or delete what §2 removes. Don't start over.
- **The pair is the point.** In every task, ask what the *other* one is doing. A move that shows only one of them isn't finished.
- **LMB, RMB and the sword swap are the kit.** Spend the effort on their timing curves, contact frames and whole-body poses.

**Commits (every task):**
- Work on the branch `feat/fnj` (it already holds the first F&J build). Never commit to `master`.
- Commit when each task's *Done when* holds, and again after fixes the user asks for at a checkpoint. Commit only once `npm run check` passes.
- Commit under the repo's configured git identity (the user's), with no `Co-Authored-By` or other Claude attribution, even if a system reminder suggests one.
- Messages: `T<n>: <task title>` for a task, `Checkpoint <n>: <what changed>` for review fixes. Large tasks may add intermediate `T<n> (wip): …` commits, as long as each passes the check.
- One commit per task at least; never two tasks in one commit.
- Don't push unless the user asks.

**Checks for every task:**
- `npm run check` passes (987 tests at the start of the phase), including the other five fighters' sims. They must play exactly as before.
- Play the changes in the browser after choosing F&J: clean console, about 60 FPS, sane HUD values. If pointer lock can't engage in the in-app browser, say so in the task's deviation line and rely on sim tests, pose tests and a still-pose preview.
- New tunables are schema entries in `fnj.<id>` sections and show in the F1 panel.
- Each new `ability:used` variant replays on remote presenters (spec §3, "Remote players").
- Nothing gets stuck: respawn (F4), a fighter switch (Tab) and being launched in the middle of the new move all restore both characters.
- Each checkpoint report lists what to try, with a screenshot or short description of each move.

**Relation to the other phases:** phase 5's T62 (George feel gate) and phase 1's T15–T16 (atmosphere, performance) are still open and can be signed off at any checkpoint here.

---

### [x] T124 — Restructure and strip
**Read:** §1, §2, §3, §15; the whole of `fighters/fnj/`; architecture.md §4.
**Scope:**
- The §1 definition and module order. Split `DoubleControl` into `Duo`, `Arsenal` and `Combo` (still today's simple one-two attack), with inert modules for the other slots that only report a tray status.
- `arsenal/pairs.ts`: the three pairs, grass → night → demon, starting on grass. Gold leaves the rotation; its model stays. `fnj.pair` replaces `fnj.sword` as the remembered look. 2 changes the pair whoever leads.
- Delete `Flank`, circling, its tunables and its tests. Blue J leaves key 2 (keep the rig for T141).
- Split `DuoPresenter` into the `view/` files. `actionRules.ts` with the §15 table.

**Tests:** the rotation order and wrap from either leader; no circling after repeated hits; the first-build tests that §2 keeps still pass.

**Done when:** F&J play as before minus circling, 2 cycles three swords, and no file in the folder is over about 300 lines.

*Deviation:* pointer lock wasn't tried in the in-app browser; play was checked by sim tests and still previews.

### [x] T125 — Formation, the camera swap and the pivot
**Read:** §4, §5; movement-system.md §11 (camera).
**Scope:**
- `duo/formation.ts` (pure: the symmetric slot, lane yaws, the running blend) and `PartnerBody` (own-pace catch-up, leash, `constrain`, `attachPoint` every tick).
- The centred camera and J's lower view.
- 1 as the camera turn: teleport, resize, undo when there's no room, the wait for contact. Delete the walk-past switch from the sim and the presenter.
- The partner's own stride and turning from the distance it really covers.

**Tests:** §18 "Formation" and "Swap".

**Done when:** turning on the spot pivots on the one you control; the other stands angled 45° out; pressing 1 swings the camera 45° onto the other one and neither of them moves a step.

*Deviation:* beside a wall, a swap may shift the bigger body up to 0.12 m to fit. Pointer lock would not engage in the in-app browser, so movement was checked by sim tests and the swap through the live HUD and camera.

### [x] T126 — The jolly run, faces and J's hand launch
**Read:** §6; visual-direction.md §9, §10.
**Scope:** `view/poses.ts` (idle, walk, run, sprint, jump, fall for both, bounced half a stride apart), `faces.ts`, J's rubber legs and lagging ears; `HandVault` and `VaultState` with J's platform hand and his snap back up.

**Tests:** §18 "Vault" and the sprint pose test.

**Done when:** they skip along side by side, smiling and bouncing in turn; the double jump clearly comes from J's hand, with a dip, a heave and a launch you can feel.

*Progress:* the launch physics (`HandVault`, `VaultState`) are in, using shared poses; as J the lift has no `followLag`. The jolly run, the smiles and the hand came with T144; ears and other faces were dropped (see its deviations).

### [x] T127 — Sword carry and swap animations
**Read:** §8.
**Scope:** hilts of the stowed swords in the backpack; the grass coil on the forearm, shown only when grass is stowed; the two-handed stow and draw, the coil and uncoil; J's hand morph. The pack is still cosmetic in combat here: swapping only blocks the next stroke for `swapTime`.

**Tests:** §18's hilt and coil tests; the pose is continuous through a swap interrupted by another swap.

**Done when:** every one of the three swaps shows where the old sword goes and where the new one comes from, in both directions, without ever feeling slow.

*Progress:* `swapTime`, the buffered press and the coil showing only when grass is stowed are in. The hilts, stow and draw came with T144, and a swap that cuts into another runs on from where his hand is. *Deviation:* J has no morph on the press, because he only takes a shape on to attack.

⏸ **Checkpoint 1: two bodies, one player.** Try:
- Turn on the spot, circle-strafe and sprint in figures of eight as F, then as J.
- Press 1 standing, running, in the air and next to a wall.
- Double-jump with both leading. Swap swords standing, running and in the air.

### [x] T128 — The beat, night sword and J's punches
**Read:** §7, §9.2 (LMB and J's assist); combat.md §3–§5.
**Scope:**
- `combo/beat.ts` (pure) and `Combo.ts`: strokes, the partner's half-beat answer, the beat count, buffering, `comboGap`, lunges, the attack-speed factor (1 for now), the swap that cuts recovery.
- `targeting.ts`: arcs from each striker, the mark, multi-hit.
- The night sword's six strokes and its aura; J's alternating stretchy punches. The other two pairs use placeholder strokes until their tasks.

**Tests:** §18 "Beat" and "Targeting".

**Done when:** holding LMB on the night sword is a fast, elaborate six-hit combo with J's fists landing exactly between the cuts, from their own angle.

*Progress:* the beat, the partner's answers, buffering, lunges, the mark, multi-hit arcs and the six night strokes' timings and damage are in. J's fists alternate and F's cuts alternate forehand and backhand. Every `bigEvery`th answer is flagged but still a plain punch until T130; `chaseLunge` waits for the set-ups. Still open: the sword's aura and each stroke's own animation (character art).

### [x] T129 — Curse (shared) and haste
**Read:** §3 (Curse), §9.2 (Curse, RMB).
**Scope:** the `'curse'` effect in `CombatEffects`, `CombatWorld.dealHit`, the protocol check and the status tag, with the two common `combat` keys; `CurseView`; `Haste` with the two-handed cast and the aura; the beat reads its rate. Add curse to combat.md §3 and §11.

**Tests:** §18 "Curse"; haste shortens every sword's beat and J's answers with it, and ends on time.

**Done when:** a cursed dummy visibly rots, takes ticking damage and flies further; haste makes F a blur for four seconds.

*Progress:* the curse, haste, their smoke (`CurseView`, `NightAura`, which also gives the night sword its T128 aura) and the `CURSED` and `HASTE` tags are in. 2 waits for the cast to take effect. Still open: the two-handed cast pose (character art).

### [x] T130 — Demon sword, and night's big: grab and hammer
**Read:** §7.4, §9.3 (LMB, J's assist, RMB), §9.2 (Big).
**Scope:** the three heavy swings with J's two quick punches per beat; the `bigs/` interface (telegraph, contact, set-up) and the hammer; the first sandwich, night → demon; Blood Cleave.

**Tests:** §18 "Sandwich" for night → demon.

**Done when:** on night, J grabs the dummy, pulls it in front of F and hammers it flat; 2 on the slam and the demon sword lands on it while it is still stunned, and a late 2 is too late unless F is hasted.

*Progress:* the demon swings, J's two punches per beat, `combo/bigs/` (`Setup`, `Hammer`), the night → demon sandwich, Blood Cleave and the broken ground (`Cracks`) are in. *Deviation:* once an enemy is placed, 2 cuts even an unlanded night stroke, or waiting for its contact would eat the window. Cleave adds `cleaveSwing`, `cleaveRecovery`, `cleaveWidth`, `cleaveSpeed`, `cleaveFull` and `cleavePopFull`. Still open: the lean of the three swings and the hammer hand (character art; both use existing strokes with a bigger fist).

⏸ **Checkpoint 2: the first sandwich.** Try:
- Hold LMB on night and on demon. Haste, swap to demon, swap back when it runs out.
- Night until J hammers, 2, demon. Do it late, then hasted.
- Hold LMB without swapping: it should still flow.

### [x] T131 — Tendril, the grass whip and the bat
**Read:** §3 (Tendril), §9.1 (LMB), §9.3 (Big).
**Scope:** `view/Tendril.ts`; the four whip strokes with the tipper; J's bat big with the twirl, the leg kick and the swing-through, placing the enemy at the tip; the demon → grass sandwich. J's grass assist is a temporary stand-in here; T133 replaces it with the spiky ball, his only attack in this pair.

**Tests:** §18 "Grass" (tipper) and "Sandwich" for demon → grass; the tendril allocates nothing per frame.

**Done when:** the grass sword lashes out and cracks at the tip; J bats the dummy out to exactly that distance, and 2 cracks it there.

**Progress:** the whip, its tipper, the bat and the demon → grass set-up are built and tested. Still open: J's leg-kick pose and a pose of its own for each whip stroke. Deviations: from the bat's contact (not just the landing) 2 cuts F's stroke, or he would miss the stun; F never steps inside the whip's tip zone.

### [x] T132 — Grass RMB: snare, slam and yank
**Read:** §9.1 (RMB).
**Scope:** `heavy/Snare.ts`: tap or hold, the wrap, the floor slam, the hold and its release, the yank to J, LMB during a hold.

**Tests:** §18 "Grass" (hold, tap); the target's reset, a wall in between, and F being launched all free it.

**Done when:** holding RMB wraps the dummy, slams it down and keeps it there until you let go; a tap drops it at J's feet.

*Progress:* `heavy/Snare.ts` (wrap, slam, hold, yank) and its whip and coils are in. LMB during a hold comes with J's ball in T133, his only attack in this pair. *Deviations:* a tap is anything under `snareTap`; both start with the same wrap and small lift, so neither waits; the hold breaks 2 m past `snareRange` or behind cover. Still open: F's own poses for it (character art).

### [x] T133 — The spiky ball
**Read:** §9.1 (J's assist, Big).
**Scope:** the morningstar hand and its stretched arm, the orbit while LMB is held, the auto-aimed flail that drags the enemy back; the grass → night sandwich. This closes the loop.

**Tests:** §18 "Sandwich" for grass → night; the orbit hits all round but no faster than `orbitTick` per enemy; the flail aims for itself and respects walls.

**Done when:** grass → night → demon → grass works as one endless combo, each big attack feeding the next sword.

*Progress:* the orbit (`combo/Orbit`), the flail (`combo/bigs/Flail`), `BallView` and the grass → night set-up are in, and the loop is tested all the way round. *Deviations:* LMB while F holds a snare has J pelt whoever is pinned with the ball, without dragging them; strokes lunge up to `chaseLunge` at the mark at any time, not only after a big attack, or a demon swing from 80 % would end the combo. *Tuning:* from about 40 %, repeated whip cracks launch them out of the flail's range.

*Checkpoint 3 changes (the user's calls):* the grass sword, flail and snare reach five times as far; the snare never breaks while RMB is held; big attacks always come out on their beat, F pauses for them, and a closing ring and tile 2 show when to swap (`swapPause`); the whip is the sword's own blade (`view/LivingBlade`, replacing the separate tendril); every stroke and big attack has its own full-body motion (`view/moves`, `view/jMoves`), which closes the "poses" items left open in T128–T132. The bat swings level, all the way round him, with a trail.

⏸ **Checkpoint 3: the full loop.** This is the kit's core; spend the review here. Try:
- The full rotation on one dummy, swapping on every big attack.
- The same without ever swapping, one sword at a time.
- Snare, then hold LMB; yank into the ball; several enemies at once (F8).

### [x] T134 — Leading as J
**Read:** §10.
**Scope:** J's five-stroke flurry; F's answers with each sword and his three big attacks; `BallSpin`, `Hammer` and `Bat` on RMB, aimed by hand and launching; 1 in the middle of a combo hands the beat over.

**Tests:** F's answers use the active sword and alternate; each F big lands the enemy inside J's matching RMB; the ball grows while held and always comes back.

**Done when:** J is as complete to play as F: hold LMB for the flurry, and use RMB on whatever F sets up.

*Deviations:* F's big attacks come every 4 of J's beats whatever the sword (`bigEveryJ`), and J pauses for them for RMB, which is what they set up. RMB pressed early waits for them. F's demon pop is a crack in the ground reaching 30 m, because his demon swings knock high-percent enemies out of any short range. The ball's throw reaches 45 m, to match the flail. Checked by sim tests and frame strips; pointer lock doesn't engage in the in-app browser.

### [x] T135 — Bat into grass
**Read:** §10 ("Bat into grass").
**Scope:** the chase window after a bat launch, F's automatic snare out of the air, the slam and the short hold; the baseball polish (twirl, leg kick, follow-through, watching it fly).

**Tests:** the snare catches a launched dummy within the window and range and not outside them; holding RMB extends the pin.

**Done when:** J bats the dummy away, 2, and F's sword snatches it out of the air and slams it down.

*Deviation:* `chaseRange` is 60 m, not 16, to match the five-times grass sword: a hard bat hit is past 16 m well inside the window. 1 works while F holds them, so you can take him over mid-snare.

⏸ **Checkpoint 4: both sides.** Try:
- Every pair as J: LMB, RMB, tap and hold.
- Swap leaders in the middle of combos and big attacks.
- Bat, 2, snare, then keep going as F with 1.

*Checkpoint 4 changes (the user's calls):* as F, J's big attack needs LMB held; as J, no "Now!" and no ring; F's demon pop starts sooner, goes higher and leaves a longer moment for the bat, which tilts up to meet them; F keeps using his big attacks while LMB and RMB are both held; the hammer grabs from 16 m; bat into grass pulls them in, and pins only while RMB is held; a snared enemy no longer gets the bat's speed back when let go. Also: hammer into demon blood (2 after a hammer by hand has F cut them), and F casts haste as his big attack only once the last one has run out.

### [x] T136 — Aww Yeah punch
**Read:** §11.
**Scope:** `DoublePunch`, the thorned grass arm (thick `Tendril` and fist crown), J's giant fist, the held hero pose, on the ground and in the air.

**Tests:** the box hits both lanes; the partner turns parallel and returns; the cooldown.

**Done when:** 3 gives a side-by-side hero punch that holds its pose, with a monstrous grass arm bursting out of F's shoulder.

### [x] T137 — The Suit: transformation and body
**Read:** §12 (Look, Enter, Idle, Movement, Exit).
**Scope:** `Forms` and `suit/`: phases, room check and retry, the profile and body, `suitLook.ts` with the springy muscles, the open mouth, the dolphin dive, the inflation, the flex, the idle double biceps, the sprinter's run, the exit.

**Tests:** §18 "Suit" (room, restore).

**Done when:** F dives into J's mouth, the Suit swells up and flexes with bouncing muscles, sprints like a freight train, and pops back into the two of them.

### [x] T138 — The Suit: attacks
**Read:** §12 (Attacks).
**Scope:** the alternating punches, the both-buttons thunderclap, the held-jump elbow drop.

**Tests:** §18 "Suit" (alternating, clap); a tap jumps and a hold drops; the drop lands on the aimed point within `dropRange`.

**Done when:** hammering left-right-left-right is a barrage, the clap clears the area, and the elbow drop shakes the ground.

⏸ **Checkpoint 5: the set pieces.** Try:
- Aww Yeah on the ground, in the air and into a crowd.
- The Suit in the open and under a low ceiling; sprint, punch, clap, elbow drop; 4 to leave early; let it run out in mid-air.

### [x] T139 — Launch F: load, aim and flight
**Read:** §13 (steps 1–5, first ending; Safety rules).
**Scope:** `launchPath.ts` (pure), `LaunchF`, `fnj.launch`: the load, growth, aiming, F's arrow flight, J following on the same path, the world impact and re-forming. After `flyTime` in the air it simply falls until T140.

**Tests:** §18 "Launch F": spacing, walls, floors, and every phase × launch, respawn, fighter switch and falling out of the world.

**Done when:** J loads F like an arrow, fires him exactly where the crosshair points, and lands right behind him, every time.

*Deviation:* J's growth is only drawn (his capsule stays small, so loading never needs room), F stops when his sword's tip hits rather than his body, and loading starts on the ground.

### [x] T140 — Launch F: the parasol and swapping in flight
**Read:** §13 (second ending, "Swapping").
**Scope:** the ballistic arc, the parasol form and the drift, Ctrl to let go, swapping leaders in flight and while drifting, F's strokes under the parasol.

**Tests:** §18 "Launch F" (swap changes neither position); an upward shot always ends drifting; landing re-forms; LMB does nothing while diving.

**Done when:** firing F at the sky ends in a gentle drift under J's canopy, and 1 switches view at any moment without a jolt.

*Deviation:* 2 stays off under the parasol too, and a sky shot keeps only 35 % of its speed at the end of `flyTime`, or they would drift for half a minute.

### [x] T141 — Blue Form: flight, and F alone
**Read:** §14 (Look, F on his own, fly, End).
**Scope:** the blue flight pose, wings, spikes and tail; `fnj.blueFlight` with the erratic presentation; F guarding and striking by himself where he stands; the streak home and folding back.

**Tests:** §18 "Blue Form" (F, the return).

**Done when:** J peels off as a wild blue bat-thing and swoops around while F holds his ground and hits what comes near; at the end J shoots straight back to his side.

*Deviation:* Blue Form starts at once, on the ground or in the air, with no wind-up; F's own capsule doesn't exist while he guards, so enemies can walk through him, as they can the partner.

### [x] T142 — Blue Form: arms and flurry
**Read:** §14 (RMB, LMB).
**Scope:** five `Tendril` arms with their own pooled reels, the pull and carry, drops; the eight-limb flurry and its finisher.

**Tests:** §18 "Blue Form" (at most five); everything held is freed by release, the time limit, the end of the form, a launch and a respawn.

**Done when:** RMB reels in up to five enemies at once and LMB tears into all of them in mid-air.

*Deviation:* the arms keep reaching while RMB is held, `armHold` counts from the first catch, and catching nobody costs no cooldown. Everyone let go drops from rest. The camera pulls back (`cameraScale`) so his whole body and all five catches fit.

*Checkpoint 6 changes (the user):* J is a giant who stands side-on and slings F out of his rear from high up; blue J is ×2.3, built of blocks, drawn steadily on his path, and every flurry hit has a crescent and a star. Then: the arms have no cooldown, F is held in the middle of the view, only a shot aimed up ends under the parasol, blue J is an upright, faceted gumdrop traced from their second picture, and each flurry hit is a part of him grown huge.

⏸ **Checkpoint 6: launch and Blue Form.** Try:
- Launch F at the floor, a wall, the horizon and straight up. Swap during each.
- Get hit while loading and while drifting (F1 → Combat → "Hit player").
- Blue Form with F8 enemies: arms, flurry, fly far away, let it run out.

### [x] T143 — HUD
**Read:** §16; gui.md (tray, tags, hints, forms).
**Scope:** the theme and forms, every label by leader, pair and form, the beat bar and set-up flash, timers, tags, hints and icons.

**Tests:** labels per context; DOM writes only on change.

**Done when:** the tray always says what LMB, RMB and 1–4 will do right now, and the flash tells you when to swap.

*Deviations:* the leader's accent is the live theme, not a form, so 1 never rebuilds the HUD; the flash is on tile 2, the button it asks for, and also marks J's own bat and hammer follow-ups; the clock no longer jumps when a form rebuilds the HUD (George's too).

### [x] T144 — Look and animation polish
**Read:** §6–§14 (look lines); visual-direction.md (performance budget).
**Scope:** audit every move against the spec, LMB, RMB and the swap first: anticipation and follow-through, contact frames matching the sim, what the partner does, faces, telegraphs. The worst case: Blue Form with five arms, F's grass whip, and curse on every enemy, at about 60 FPS.

**Done when:** every move matches the spec in play at about 60 FPS in the worst case.

*Progress:* the audit and the user's list are in: whole-body sword strokes (`view/fBody.ts`), the sword carried easily, drawn from the pack and unsheathed from his arm (`view/Wield.ts`, `view/Pack.ts`), the jolly run and the crouch (`view/gait.ts`), rubber that widens into the fist (`view/Sleeve.ts`), J's smile and plain colours, the pull-out after a landing, and the double jump's hand (`view/HandLift.ts`). Blue J is one skin and one outline (`blue/bake.ts`): five arms holding five enemies, with F's whip out, take 31 draw calls (without shadows or the arena) and about 1.4 ms of script a frame. In a real match at 1920×1080 (Radeon 780M, waiting for the GPU every frame), blue J's arms in a cursed crowd with F fighting beside him average 11 ms a frame, 17 ms at worst; an earlier run had one 0.2 s hitch as the arms first came out, not seen again. The arena alone is about 410k triangles, over the 250k budget (T16's to settle).

*Deviations:* he draws with his right hand alone, in 0.44 s (0.62 s for grass), and a stroke cuts it short; no `faces.ts`; J's ears don't lag.

### [x] T145 — Docs sync
**Read:** CLAUDE.md; input-and-controls.md, combat.md and gui.md; characters/README.md.
**Scope:** make `f-and-j.md` the as-built doc (record deviations as one-liners, drop §2's removals); add F&J sections to the docs above; replace the README's F&J section; CLAUDE.md's intro and controls. Tell the user to press *Reset all* for F&J once.

**Done when:** no doc describes the first-build F&J.

⏸ **Checkpoint 7: full kit review.**

### [x] T146 — Feel gate
**Scope:** the user plays the whole kit and tunes with F1. Bake the exported JSON as CLAUDE.md describes. Settle or keep each §17 item.

**Done when:** the user signs off F&J.

*Signed off by the user (2026-12-27) with the current defaults; nothing to bake. §17's provisional choices stay as built.* **Phase 9 is complete.**
