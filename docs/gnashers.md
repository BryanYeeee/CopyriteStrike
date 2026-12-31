# Gnashers

A pack enemy for the Colosseum, separate from the mannequin horde (`arena-horde.md`). Eyeless, all teeth and tongue, about 1.8 times J Christ's size (*Body size*, live). They gallop on all fours, surround you, and pile on. Press **7** to summon **339 Gnashers**. Clearing one pack supplies exactly 113 spots for each of three Breakers. Repeated summons respect the 4,000 live Gnasher limit. P, F4 and F8 clear them. Adjust the pack settings in the F1 panel under **Gnashers (7)**.

## Breaker spawn

Each Gnasher leaves one persistent blood spot where its body bursts. Every **113 spots** rise in streams and merge into one orb 8 m above clear sand, preferably in front of the camera. A Breaker unfolds from the orb and lands after 4.1 seconds. Extra spots wait for the next orb. For example, 229 kills produce two Breakers and leave three spots. Resetting the pack clears spots, pending spawns and landed Breakers.

At most **three Breakers** can be on the field at once. Blood waits on the ground until a slot opens. Each Breaker has 120 HP. A defeated Breaker bursts and contributes one blood spot. Temporary hit splatter and soul pickups never count toward the 113. Setting *Gore amount* to 0 switches the summoning effect to teal.

## Breaker attacks

Breakers pursue at the live Gnasher *Gallop speed* (20 m/s by default).

- Within 8 m the Breaker reaches for you. Dodge past the claws during the windup or get caught. In the close-up, press **Space** (Jump) **8 times in 3 seconds**. Holding counts once. F and J are held in separate claws and share one escape attempt. Escape launches you clear without damage, deals 15 damage to the Breaker and stuns it for 2.5 seconds. Stars mark the opening for follow-up hits. Failure adds 100% damage before normal defenses. A two-second grace period prevents immediate repeat grabs.
- From 30 m away it marks a 9 m radius landing zone, charges for 1.05 seconds, then leaps up to 65 m. Leave the circle or get more than 3 m off the ground before impact to avoid the 30% slam.

## GOLB arrival

The third Breaker death burst in the encounter triggers a seven-second cutscene. The kills can come from different waves. Local combat pauses as red clouds circle and GOLB descends into the centre of the Colosseum. The giant stays idle above the sand. His collision mesh becomes active when the scene finishes. More kills cannot replay it until the pack resets (P, F4 or F8).

## Large model previews

Open [the 3D viewer](http://localhost:5173/gnashers.html) with the dev server running. Drag to orbit, scroll to zoom, and use **Scale reference** to show or hide a regular Gnasher. The viewer opens on Breaker. Harvester and the Basilisk are preserved as models available only in the viewer.

`src/combat/enemies/gnasher/giant/model.ts` builds the two rest poses in metres, facing +Z. The jaw, tongue and limb segments have individual pivots. The viewer has its own entry point and loads independently of the game.

## 1. Code
`src/combat/enemies/gnasher/`

| File | Holds |
|---|---|
| `GnasherPack.ts` | spawning, the per-tick order, bowling, deaths |
| `giant/Breaker.ts`, `giant/BreakerCutscene.ts` | pursuit, attack timing, escape challenge and close-up |
| `giant/BloodSpawn.ts`, `giant/BloodSpawnView.ts`, `giant/BreakerView.ts` | blood queue, spawn timing and placement, orb and Breaker rendering |
| `Hunt.ts`, `Crowd.ts` | running, encircling, spacing; how far back each one stands |
| `Pounce.ts` | taking turns, the leap, clinging, biting, being thrown off |
| `Gnasher.ts`, `KnockbackBody.ts` | individual health and tumbling, shared flight and collisions |
| `PackContext.ts`, `PackGrid.ts`, `pile.ts`, `Souls.ts` | shared context, neighbour lookup, places on the player, soul pickups |
| `gait.ts`, `GnasherRig.ts`, `gnasherMesh.ts`, `GnasherView.ts` | foot placement, posing, model, instanced drawing (render only) |
| `crowdPoses.ts`, `crowdMesh.ts`, `CrowdView.ts`, `gnasherShader.ts` | the baked poses, low-poly model and single draw for the far ones; shared lighting (render only) |

`vfx/Gore.ts`, `vfx/BiteOverlay.ts` and `ui/HordeFeedback.ts` show the hits. The sim announces what to draw through `gnasher:burst` (one reused payload: don't keep it) and `gnasher:kills` (once per tick).

## 2. Behaviour
`emerge → hunt → crouch → leap → cling`, with `skid` after a miss, `stun → rise` after a hit, and `dead`.

- **Hunt:** each owns a bearing round the player, so the pack closes from every side. In the ring, some race round on all fours while others rear up and stalk.
- **Crowd:** each stands just outside the ground taken by everyone closer, so a big pack becomes a deep crowd (about 83 m at 4,000) that presses in as its front dies. The rows behind mill round in rings, neighbouring rings opposite ways. Past 16 m they steer every second tick, past 32 m every fourth.
- **Pounce:** they take turns, 0.17 s apart, from different sides. A red glow and a crouch (0.34 s) warn of each one.
- **Pile:** up to 6 cling on, the sides and front first: one square on the back would hide the fighter from the camera. Each bites every 0.42 s and slows you 9%. Bites never cause hitstun, so you always keep control.
- **Getting free:** a dodge, air roll or air jump throws the whole pile off and stops new grabs for 0.4 s. So does moving faster than 17 m/s.

## 3. Knockback and kills
Breakers share the pack’s hit pause, blood spray, knockback, wall rebounds, skidding and bowling. Their heavier bodies pitch back and slump during stun. Every launch moves at least 9 m/s, and a kill at least 18. Bodies tumble, bounce off sand and walls, skid, and bowl over whoever they hit; a bowled one can die and bowl the next, up to *Longest bowling chain* bodies from your blow. Without that limit a dense crowd tramples itself to death. The dead burst after 0.75 s and drop a soul, which flies to you and heals 0.3%.

## 4. Feet
`gait.ts` plants each foot at a world position and leaves it there until it lifts, and the stride advances by ground covered, not time. So feet can't slide at any speed, on turns or through hitstop. Two-bone limbs then reach for the feet. `gnasher.sim.test.ts` runs a real pack and requires a planted foot to move exactly 0 m.

A rig works at the model's scale and is then scaled up, so bigger bodies take longer, slower strides.

Only the nearest 60 within 34 m are posed this way. The rest play the same strides baked to a texture (a stalk, a trot and a gallop), also advanced by ground covered and scaled by body size, so their feet keep pace too (`crowdPoses.test.ts`). They can slip a little when moving sideways.

## 5. Feedback
- **On the body:** white flash, squash, longer hitstop, starburst, blood along the blow, incidental stains that fade over 7 s or faster when an orb forms, a burst on death.
- **On the screen:** a white hit marker (red and bigger on a kill), gold KO, a kill streak that ends 3.5 s after the last kill, red arcs toward whoever bit you, a red vignette that grows with the pile, and a dodge hint from three bodies up.
- The red vignette and arcs are drawn in WebGL. As page elements they cut headless Firefox from about 60 to 18 FPS, so don't move them back to the DOM.
- **Time and camera:** a kill freezes the sim 35 ms, more for multi-kills, never more than 110 ms or closer than 0.22 s apart (`GameLoop.freeze`). It shakes the camera with it: 0.05 m, a little more per extra kill, 0.1 m at most (*Kill shake*, *Biggest kill shake*). Hits on Gnashers don't shake it themselves, because a crowd takes them by the dozen.

Blood, stains and starbursts scale in the VFX section; *Gore amount* 0 turns the blood off.

## 6. Cost
One draw call per body part for the near ones (11), one for the crowd, plus shadows and souls.

Measured with about 3,800 alive in the full game, headless Firefox at 1280 × 715 on the development PC, Spidass fighting: about 7 ms a tick for the pack, 4 ms a frame to pose it, and 1.5–2.5 ms of GPU time to draw it. It averaged 49 FPS with the page HUD hidden and 21–23 with it shown. Headless Firefox probably composites the page without the GPU, which would inflate the HUD's share; a normal window has not been measured.

The cost is the number of bodies, not their triangles, so simpler models save little. Fewer posed rigs (`RIGS`) and fewer bodies are what help.
