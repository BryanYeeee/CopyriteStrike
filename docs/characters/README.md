# Roster

Copyrite Strike's fighters. **Shared foundation, unique expression:** every fighter runs on the same motor, input, camera, combat, HUD and panel, and adds its own mechanics through extension points (`architecture.md` §4). Each fighter's full kit lives in its own doc; this page is the summary.

**Tiers** (by mobility and power): **Bystander** (ordinary people) · **Street** (enhanced athleticism, equipment or limited powers) · **Alpha** (exceptional mobility, supernatural abilities or powerful combat mechanics) · **Unfair** (far beyond ordinary fighters). Tiers are design intent, revisited after playtesting.

| # | Fighter | Tier | Flair | Kit |
|---|---|---|---|---|
| 01 | Spidass | Alpha *(proposed)* | — | `docs/spidass-kit.md` |
| 02 | J Christ | Alpha *(proposed)* | — | `docs/characters/j-christ.md` |
| 03 | George Pig | Alpha *(provisional)*; Unfair in Dinosaur Mode | SMALL PIG. MASSIVE PROBLEMS. | `docs/characters/george-pig.md` |
| 04 | 4V4T4R | Unfair | FOUR ELEMENTS. ONE FAN. YOUR TURN IS OVER. | `docs/characters/4v4t4r.md` |
| 05 | M-Man | Alpha *(proposed)* | PUNCH THEM AWAY. BE THERE WHEN THEY LAND. *(proposed)* | `docs/characters/m-man.md` |
| 06 | F&J | Alpha *(proposed)* | — | `docs/characters/f-and-j.md` (phase 9 target); first build [below](#06-fj) |

## 01 Spidass
A web-slinging momentum fighter. **Movement:** fast sprint, web swing and zip, wall crawl and wall jump, flip double jump. **LMB** web shooter (spread during a flip) · **RMB** web swing, or tether an enemy and yank it · **1** electric web · **2** concussive 360 · **3** spider drone · **4** web bomb. **Identity:** flow through the city on webs and pull enemies into kicks.

## 02 J Christ
A floaty, ability-driven fighter. **Movement:** slow on the ground, floaty in the air, a cloud double jump with wings. **LMB** boomerang book (hold to keep it out as a hovering platform) · **RMB** holy water or wine flasks that burst into fountains · **1** Surf Mode on the cross-turned-board · **2** Water to Wine (toss, clap, catch) · **3** Breakdance (hold) · **4** Ascend and draw the Holy Sword: heavy chop combo (a sprint uppercut, an air strike slam), a spinning top and air flips on RMB, a thrown sword and superman dive or a Holy Slam on 1, a toss on 3. **Identity:** height from abilities, props that leave and come back.

## 03 George Pig
A bouncy, chaotic mud-and-recoil fighter. **Movement:** an ordinary walk, a very fast continuous bunny-hop run, belly-slap jumps with a tiny fart puff, fast slides and rolls. **LMB** mud ball that leaves a puddle; holding it while hopping chains throw → hop → splash · **RMB** Big Oink, a shove whose recoil launches him · **1** Cry, a tear fountain whose water patches speed him up · **2** Backflip Dash, a fart-jet flying tackle · **3** Cookie Meteor · **4** Dinosaur Mode: a giant dinosaur with a chomp and tail combo, a sustained roar and bigger versions of 1–3. **Identity:** he makes his own landing targets and his own propulsion.

## 04 4V4T4R
An elemental fighter whose moves chain into each other. **Movement:** 1 cycles Air → Water → Earth → Fire, and each element has its own run, sprint and jumps. Air has a jetpack and a scooter whose ball becomes a projectile, Fire hovers, and Water slides further. Ctrl+1 cycles backward. **Air** wind slashes, inhale and windbox, glide · **Water** wave ramps, freezing them into ice ramps, Bloodbend lift or slam · **Earth** up to four raised walls, launched, or carried and thrown · **Fire** alternating fire punches, a clap ring or a fire dive slam, a lightning strike; fire and lightning detonate walls · **3** a stance for the current element that lasts across switches and changes the other elements' moves · **4** Avatar State: a giant in free flight, streaming rock, water and fire · soul sight always on. **Identity:** switch elements mid-combo to cash in one element's setup with another.

## 05 M-Man
A cheerful flying brawler who juggles enemies in the air. **Movement:** he floats, never walks; hold Space to fly toward the camera, tap Shift to roll, strafe lying on his side. **LMB** jab, or hold a six-punch combo · **RMB** hold to zoom (fly-by punches, carry an enemy off, a timed charged punch), tap to burst or flank behind an enemy · **1** laser eyes, or heat vision on the one he carries · **2** Meteor Dive · **3** Sky Breaker, or a spike while carrying · **4** Music Man, a guitar that stuns everyone near. **Identity:** punch them away, get behind them, punch them back.

## 06 F&J
**In progress.** Phase 9 rebuilds this fighter to `docs/characters/f-and-j.md`. What follows describes the first build, which is what the code does until those tasks land (T145 replaces this section).

F starts in front with J behind him on the right. They share one damage meter. Only the leader takes hits.

- **Q / LMB** starts a two-part attack. As the leader strikes, the partner winds up for 0.32 seconds. F raises his sword for a slash. J draws back a growing fist for a stretching punch. Hold to repeat.
- **Automatic circling** starts when a second Q / LMB attack hits the same enemy within four seconds. The two hits of a single attack count once. The partner runs behind the enemy, then changes position after each follow-up, cycling through the left flank, right flank and back to centre. Each hit refreshes the window. The partner runs back if the window expires, you hit a different enemy or the target resets or moves more than 10 metres away.
- **1** switches the leader. They walk past one another over 0.46 seconds. Pressing Q during the switch queues the next attack.
- **2** cycles F’s sword while he leads. The order is gold → green → red → purple → gold. F keeps his sword while J leads and starts each life with gold. All four swords share the same damage and reach.
- **2** switches J between gold and blue while he leads. Blue J stands 2.4 metres tall, matching 4V4T4R. He needs room to grow. J keeps his form when F takes the lead and returns to gold on respawn.
- **F1 → Double control** adjusts the windup, flank speed, timing, reach, damage and knockback.
