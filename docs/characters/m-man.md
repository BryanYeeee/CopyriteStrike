# M-Man (phase 8)

Character 05. A punchy, fast, whimsical brawler who flies and juggles enemies in the air: punch them one way, fly after them, get behind them, punch them back. `phase-8-roadmap.md` builds this spec.
- Everything lives in `fighters/mman/` except the three shared extensions in §3. Spidass, J Christ, George and 4V4T4R don't change in code, tuning or feel.
- **Focus.** LMB and RMB are the kit. They get the polish budget: every frame of their animation, their timing curves and their hit feel. 1–4 are supporting tools; they must work and look right, not steal the show.
- **Feel.** He never walks. He floats, flies and poses like a cheerful 1950s comic-book hero: chest out, chin up, cape always moving, every move a little theatrical. Punches are *snappy*: a quick anticipation, an accelerating strike that lands hard, a short hold on contact, then a springy recovery.
- **Look.** A square-jawed, smiling hero (the current `look.ts`) with a sharper jaw, a toothy grin with a sparkle, and a flowing, majestic cape (§5).
- Each section ends with its tuning: `key default`, with a range in brackets when it isn't 0 to about 3× the default. Sections are fighter-scoped (`mman.<id>`). Values marked *(was x)* change an existing default.
- *(provisional)* marks a recommendation for playtesting, not settled design. §15 lists them all.
- **Original design.** He's our own character; nothing copies another game's or film's model, animation or effect.

## 1. Input map

| Input | Ground / Space flight | RMB zoom (§8) | Carrying an enemy (§8.4) |
|---|---|---|---|
| WASD | float-move (§6.2); strafing lies him on his side | steer with the mouse only | as zoom |
| Space | tap: jump · hold: fly toward the camera (§6.4); no air jump | ignored | ignored |
| Shift | hold: sprint (moderate) · tap: directional dodge (§6.5) | ignored | ignored |
| Ctrl / C | slide (as built, new look) | ignored | ignored |
| LMB | tap: left jab · hold: 6-punch loop (§7) | fly-by punch, alternating hands (§8.2); in the accel phase: charged punch (§8.5) | launch punch toward the crosshair (§8.4) |
| RMB tap | burst dash; at an enemy: **flank** behind it (§8.3) | — | — |
| RMB hold | zoom (§8.1) | keep zooming; release: drift to a stop | release: throw the enemy up 80° |
| 1 hold | laser eyes (§9) | laser along the zoom | heat-vision hold (§9.3) |
| 2 | Meteor Dive (§10) | Meteor Dive | Meteor Dive, dragging the enemy (§10.2) |
| 3 | Sky Breaker, airborne only (§11) | Sky Breaker, scaled by speed | Sky Breaker spike (§11.2) |
| 4 hold | Music Man (§12) | — | — |

```ts
abilities: {   // order matters: zoom claims LMB while zooming, carrying or primed
  secondary: () => new ZoomAbility(),
  d1: () => new LaserAbility(),
  d2: () => new MeteorAbility(),
  d3: () => new SkyBreakerAbility(),
  d4: () => new MusicAbility(),
  primary: () => new PunchAbility(),
},
passives: [() => new Flight(), () => new Dodge()],
capabilities: { sprint: true, slide: true, roll: false, airRoll: false },   // §6.5 replaces both rolls
actions: { rules: MMAN_RULES, busy: ['mman.dodge'] },
```
- `ZoomAbility` claims `primary` every tick while zooming, carrying or primed (§8.3), so `PunchAbility` only sees LMB on the ground and in Space flight.
- With `roll` and `airRoll` off, `GroundState` and `AirState` never consume the dodge press (`canEnter` is false), so the `Dodge` passive gets it. Verify this in T105; if a core state still eats it, gate that consume on `canEnter` and note the deviation.
- Movement states: `mman.flight` (exists), `mman.dodge`, `mman.zoom`, `mman.flank`, `mman.hover` (laser and heat vision), `mman.meteor`, `mman.skyBreaker`.

## 2. From the first build
Kept: the rig, costume and chest emblem in `look.ts`; the 1.2× scale; the purple portrait; `Flight` (hold Space to fly toward the camera, release to coast; it replaces the air jump). Changed: flight speed and pose (§6.4), the jaw and face (§5.1), the idle and every movement look (§6), the cape (§5.2). The README's M-Man entry is replaced in T122.

## 3. Fit with the existing systems

**Reused as is**
| System | Used for |
|---|---|
| `ProceduralRig`, `Pose`, `setJoint`, `legs`, `ActionLayer`, rig `spin`/`tilt`, sockets | every pose and action. M-Man's poses live in `mman/poses.ts` and `mman/actions.ts`; split at ~300 lines |
| `Flight` (`mman/flight.ts`) | Space flight; gains the Shift boost and the new speed |
| `ActionGate`, `ButtonClaims`, `Cooldown`, `AbilityStatus`, `PressGesture` (move `4v4t4r/PressGesture.ts` and its test to `fighters/`, updating 4V4T4R's imports; no copy) | rules (§13), zoom's LMB takeover, tap/hold on RMB, 1 and 4, the HUD |
| `CombatWorld.dealHit`, `forEachInRadius`, `findInCone`, `raycast`, `sweep`, `stunFor` | every hit. Aimed hits set `launchAngle` from the hit direction's pitch (negative = down), so no 3D launch extension is needed |
| `Reel` with `hold` and `pinned` | carrying an enemy (§8.4), with the `follow` extension below |
| `HitSpec.landing: 'stick'` and `combat:slammed` | the Meteor Dive drag slam (§10.2) |
| `overlayTuning` + `MotorApi.useTuning` | the Music Man slow profile (§12) |
| `vfx/Shockwave`, `EnergyParticles`, `HitSparks`, `ExplosionFlash`, `vfx/wind.ts` | impact rings, bursts, air rings, streams. Extend these before writing new effects |
| J Christ's ride lift (`rider.lift` pattern in `SurfRider`/`CloudRide`) | the float lift on the rig root (§6.1) |
| `Prop` | the guitar (§12) |
| `camera.hitShake` on `combat:hit` | punch shake (as built) |

**Shared extensions** (each in the task that first needs it; the other fighters must play exactly as before):
| Extension | What | Task |
|---|---|---|
| Floor bounce | `HitSpec.landing` gains `'bounce'`; `Combatant.launch` passes it through. The target's next ground contact with downward speed ≥ `bounceMinSpeed` reflects its vertical speed: `v.y = max(−v.y · bounceKeep, bounceMinUp)`, horizontal kept, once. Implement in `TrainingDummy`, the fighter combatant in `createFighter.ts` and the multiplayer protocol's launch validation. Common `combat` keys: `bounceKeep 0.8` [0–1.2] · `bounceMinSpeed 8` m/s · `bounceMinUp 10` m/s | T110 |
| Reel follow | `Reel.follow?: boolean`. A pinned, following reel moves its combatant onto `reel.point` every tick (a collide-and-slide move, so it never ends inside a wall) and copies the holder's velocity into its `velocity` for the camera and remotes. Only the owner clears it (`reel = null`) | T113 |
| Camera look turn | Event `camera:lookTurn { yaw, pitch, delay, time }`: the follow camera eases its look to that absolute yaw and pitch, starting after `delay`, smoothstep over `time`. Mouse input keeps adding on top, and the pitch stays clamped | T112 |

**Remote players.** Every `ability:used` variant this doc adds replays on remote presenters (`RemoteFighters`, `effectProtocol`, `remotePresenterSections`), in the task that adds it. Remotes see the look; the sim stays local.

**Folder layout**
```
fighters/mman/
  definition.ts  tuning.ts  actionRules.ts  hud.ts  icons.ts
  look.ts  face.ts  cape.ts  poses.ts  actions.ts  MManPresenter.ts (a thin dispatcher)
  flight.ts  dodge/  punch/  zoom/  laser/  meteor/  skyBreaker/  music/  vfx/
```
Pure math (stroke timing, charge scaling, flank path, dodge direction) goes in its own file with Vitest tests.

## 4. Movement profile
- Ground: `runSpeed 8` · `sprintSpeed 11`: moderate, nothing notable. Slide and jump as the shared defaults.
- No air jump (`maxAirJumps 0`, as built). Space hold is the only way to fly; RMB is the only way to be fast.
- Space flight is casual: `mman.flight` `speed 24` m/s *(was 30)*, `sprintSpeed 30` m/s while Shift is held (new), `response 12` 1/s *(was 18)*.
- Air control while falling: the shared defaults.

`mman.flight`: holdTime 0.18 s · speed 24 m/s · sprintSpeed 30 m/s · response 12 1/s · bankMax 35 ° (presentation)

## 5. Look

### 5.1 Face (`face.ts`, split out of `look.ts`)
- **Jaw:** replace the round chin box with a sharp, heroic jaw: two angled side planes that taper to a wide, flat chin with a small cleft (two chin boxes with a thin dark gap). The jaw is the widest part of the lower face, and the cheeks are hollow above it. Nothing round or chubby.
- **Smile:** a wide, confident grin: a white tooth bar showing upper teeth, mouth corners tilted up, a slight smirk to his left. Cheek dimples. Eyebrows raised a touch.
- **Sparkle:** a four-point star glint (two crossed additive quads, glowing white-gold) that pops at the corner of the grin: scale 0 → 1 → 0 over `sparkleTime`, slowly rotating, every `sparkleEvery` seconds while idle, and on flank arrival, a charged punch and the end of heat vision.
- The eyes get a little white catchlight. In laser and heat vision they glow (§9).

`mman.face` (presentation): sparkleEvery 4 s · sparkleTime 0.3 s · sparkleSize 0.09 m

### 5.2 Cape (`cape.ts`)
The cape is a large part of his character: always flowing, majestic, never stiff.
- Keep the rig's three mantle joints (`scarf1–3`), with a narrow cut (0.36–0.48 m at model size) and gold hem. It hangs as one sheet from the shoulders and never passes through him.
- **Spring chain:** each joint has a pitch and a roll angle driven by a damped spring toward a target. Targets come from the root's velocity in body space (speed lifts it toward horizontal, vertical speed lifts or drops it), its acceleration (a burst whips it back, a stop throws it forward over his shoulders), and his turn rate (swings it sideways). Each joint follows the one above with a lag, so motion travels down the cape.
- **Flutter:** a travelling wave down the chain, amplitude growing with speed, plus a slow idle billow so it moves even when he stands still.
- **Moments:** it wraps around him in rolls, snaps flat behind him in zoom, billows up when he falls, flares wide on the back-roll X pose and the Sky Breaker flip, and trails straight up in the Meteor Dive.
- Presentation only; it never reads or writes sim state. Contact points keep it above the floor in rolls and slides (the existing `contacts` list).

`mman.cape` (presentation): stiffness 40 1/s² · damping 7 1/s · lag 0.06 s · speedLift 0.05 rad per m/s · maxLift 1.45 rad · flutter 0.18 rad · flutterRate 6 Hz · flutterPhase 1.1 rad · idleBillow 0.06 rad · turnSwing 0.4

## 6. Movement looks

### 6.1 Float
He never walks. On the ground the rig root floats `hoverHeight` above the capsule's feet with a slow bob (presentation only, like J Christ's ride lift; the capsule doesn't change). The shadow stays on the floor. Landing from a fall squashes the float briefly, then springs back up.

`mman.float` (presentation): hoverHeight 0.35 m [0–1] · hoverBob 0.05 m · hoverBobRate 0.8 Hz · landSquash 0.12 m

### 6.2 Idle, float-move and strafe
- **Idle:** fists on hips (as built), chest out, chin up, one leg slightly bent at the knee, the other straight with the toes pointed down. The cape billows. Every few seconds a small fidget: a confident glance to the side, or a single heel-click.
- **Float-move (forward and back):** the idle legs, leaning 10–15° into the motion, with the pointed leg trailing a little and the arms loose and swinging gently. Moving backward he leans back with his arms slightly out. No steps, no foot placement.
- **Strafe (left or right):** the side-lying pose from the reference image. He rolls onto his side so his head leads in the strafe direction, his body near horizontal and his chest turned about 40° toward the camera. The lower arm props his head (elbow out, hand behind the head), the upper fist rests on his hip, and both legs, knees bent, do a lazy, alternating flutter kick. Blend it in by the lateral share of the move: pure left or right is fully lying; diagonals are partly rolled.
- **Sprint:** the float-move, leaning 25°, legs trailing straighter, one fist slightly forward. Moderate, nothing showy.
- **Jump:** a springy little hop: knees tuck, then legs snap together with pointed toes, arms lift slightly. **Fall:** a confident hero's descent: chest out, chin up, fists low and wide, one knee drawn up, the other leg straight and pointed, cape billowing up.
- **Slide:** a lounging skim: he leans back on an invisible sofa, hands behind his head, ankles crossed *(provisional)*.
- **Crouch:** the float lowers to `hoverHeight / 2`, knees up, arms folded.

### 6.3 Air streams (`vfx/AirStreams.ts`)
Thin white wind streaks trailing from the fists, feet and shoulders, in Space flight above `streamMinSpeed` and in every zoom. Length and opacity scale with speed; zoom doubles them. Pooled, instanced, one draw call.

`mman.streams` (presentation): streamMinSpeed 10 m/s · streamLength 1.2 m per 10 m/s · streamCount 10 [0–24]

### 6.4 Space flight pose
Casual and whimsical, not the two-fist superhero line (that's saved for zoom).
- Body pitched toward the velocity, about 65° from vertical at full speed. One arm loosely forward with a soft fist, the other relaxed back along his side (or on his hip at low speed). One knee bent, the other leg trailing with the toes pointed.
- Banks into turns up to `bankMax`, from the yaw rate. Looks up when climbing and keeps his chin up diving.
- **Take-off transition:** from the float, a quick anticipation (knees tuck, arms dip for `takeoffDip`), then he rotates into the flight pitch over `takeoffBlend`. Releasing Space rotates him back upright through the fall pose. Every transition blends; nothing snaps.
- Shift's boost leans him 10° flatter and stretches the trailing leg.

`mman.flightLook` (presentation): takeoffDip 0.08 s · takeoffBlend 0.25 s · flightPitch 65 ° · landingBlend 0.2 s

**Moves made while flying keep the flying position.** Any dodge, punch or other move out of Space flight stays leaning head-first; it never stands him upright first. A flight dodge holds its height and flying speed. The flight barrel roll is level with the ground and turns about his head-to-toe line, and the somersaults and the X brake start from the flying lean.

### 6.5 Directional dodge (`dodge/`, Shift tap, ground and air)
`mman.dodge` replaces the core roll and air roll. The direction comes from `wishDir` relative to the **camera** forward: forward (within 45°, or no input), back (beyond 135°), otherwise left or right. **S, A and D beat W**: holding W, a back or side key still dodges that way. **His facing stays on the camera yaw throughout**; he never turns to face the dodge.
- **Forward roll:** a tight front somersault: knees hugged to his chest, cape wrapping round him, one full turn about his right axis, opening back into the float. Velocity: the core roll's burst along the direction (`rollSpeed`, decaying). On the ground it keeps the low profile as the core roll does. This replaces the broken first-build animation.
- **Side slip (ground and falling):** no roll: he leans into the dash, lead fist on his hip, the other arm and legs trailing, then rights himself.
- **Side roll (barrel roll, Space flight only):** a full 360° roll about his forward axis: arms tucked across his chest, legs together and straight, a burst sideways (`sideSpeed`). In the air it keeps the vertical speed.
- **Back roll (brake):** stops all forward momentum on the press tick: the velocity's component along his facing becomes `−backPush`, other horizontal speed is multiplied by `backKeep`, and in the air `v.y` becomes 0 and gravity is off for the rest of the dodge. He does a backward somersault, still facing forward, and comes out in an **X pose**: arms and legs flung wide like a starfish, chest out, cape flared, held for `brakeHold` as if pushing his limbs out to stop himself. Then he floats (ground), falls (air) or resumes flight (Space held).
- **Air rings** (`vfx/AirRings.ts`): on side and back rolls, two or three expanding translucent air rings (thin tori with a soft white rim) spawn around his body in the roll plane and drift back, plus a small puff of air streaks. Pooled.
- Works from ground, air and Space flight (it returns to flight if Space is still held). Not in zoom, flank, carry, meteor, sky breaker or laser. Cooldown `dodgeCooldown` from the end of the dodge; no charges.

`mman.dodge`: forwardTime 0.28 s · sideTime 0.22 s · backTime 0.34 s · brakeHold 0.18 s · rollSpeed 13 m/s · sideSpeed 14 m/s · backPush 3 m/s · backKeep 0.3 [0–1] · dodgeCooldown 0.1 s · ringCount 3 [0–6] (presentation)

## 7. LMB: punch combo (`punch/`, ground, air and Space flight)
- **Tap:** a left jab. Every tap is a jab; presses during a jab's recovery buffer one more jab.
- **Hold:** the six-stroke loop, repeating while held: **1 left jab → 2 right cross → 3 big left uppercut → 4 right uppercut → 5 left hook → 6 right hook → 1…** Releasing finishes the current stroke and stops.
- **Timing:** each stroke has windup, strike and recovery (§7.1 table). The strike is the fast part: the fist follows an accelerating curve (cubic ease-in), reaching full extension *on* the contact tick, with a slight overshoot. The arm hangs out at full reach, then eases home (no spring back). The punching fist swells as it flies, and in Space flight he stays stretched out level. The held loop chains the next windup from the last `chainOverlap` of recovery. One loop takes about 2.8 s, each punch flowing into the next.
- **Whole body:** every stroke drives through the hips and shoulders: the torso twists up to 40° into a cross or hook, the rear foot kicks back on straights, uppercuts dip at the knees and rise through the body (the big left uppercut lifts him `uppercutRise` m), hooks swing the hips and trailing leg round, the head stays on the target. The non-punching fist guards the chin. The cape whips with each stroke.
- **Hit:** a sphere of radius `punchRadius` at `punchReach` ahead of his chest along the aim (horizontal on the ground, the full aim in the air), once per stroke on its contact tick. Hits use `landing: 'bounce'`.
- **Lunge:** during each strike he moves `lunge` m/s along the aim; if a combatant is within `lungeAssist` m and 30° of the aim, toward it instead, stopping at `punchReach`.
- **Chase:** while the combo goes on, he stays with whoever it last hit: within `chaseRange` m he flies (up to `chaseSpeed` m/s) to a punch's length from them and aims at them.
- **Own hitstop:** when a stroke connects he freezes (velocity held, action clock paused) for `selfHitstop` (big uppercut: × 1.6). The target gets the usual hitstop.
- **Air:** while a stroke runs in the air, gravity is scaled by `airGravity` so air combos keep him up. In Space flight he keeps flying slowly forward (`flightPunchSpeed`).

### 7.1 Strokes (defaults; each a `mman.punch` key)
| # | Stroke | windup / strike / recovery (s) | damage % | base / growth (m/s) | angle | Direction |
|---|---|---|---|---|---|---|
| 1 | left jab | 0.13 / 0.1 / 0.22 | 2 | 3 / 7.5 | 10° | aim |
| 2 | right cross | 0.14 / 0.1 / 0.22 | 2.5 | 3 / 9.5 | 10° | aim |
| 3 | big left uppercut | 0.2 / 0.13 / 0.28 | 5 | 9 / 23 | 75° | aim |
| 4 | right uppercut | 0.17 / 0.12 / 0.26 | 4 | 7 / 19 | 65° | aim |
| 5 | left hook | 0.16 / 0.12 / 0.25 | 3.5 | 6 / 17 | 20° | aim rotated 50° to his right |
| 6 | right hook | 0.18 / 0.13 / 0.34 | 5 | 12 / 34 | 25° | aim rotated 50° to his left |
Angles are added to the aim's pitch in the air, except that the right hook there spikes the target down (`spikeAngle` −70°) so it bounces. Jab and cross add `jabStun` hitstun so the target stays in range.

`mman.punch`: the table above · chainOverlap 0.1 s · punchReach 2 m · punchRadius 1.7 m · lunge 8 m/s · lungeAssist 5.5 m · selfHitstop 0.05 s · jabStun 0.2 s · uppercutRise 0.6 m · airGravity 0.2 [0–1] · flightPunchSpeed 12 m/s

## 8. RMB: zoom, flank, carry and the charged punch (`zoom/`)
RMB is resolved with `PressGesture` at `tapTime`: a tap is a burst or a flank (§8.3); a hold is a zoom (§8.1).

### 8.1 Zoom (`mman.zoom`)
- **Windup** (`windup`, from the hold threshold): very quick. His right shoulder turns back and the left forward, the right fist cocks by his ear, the left arm points straight ahead. He slows to a near stop (`windupDrag`).
- **Zoom:** he shoots forward at `zoomSpeed` toward the camera's forward (pitch included) and turns as the mouse turns (`turnResponse`, falling with speed as `(zoomSpeed / speed)^0.5`). Gravity 0. Pose: both fists forward, legs together straight back, body horizontal along the velocity, cape snapped flat behind him, a slight bank into turns. Streams at double length.
- **Rules:** no sprint, dodge, slide or jump while zooming. Collisions use `project` (he slides along walls); he skims the ground like Space flight.
- **Release:** zoom ends with a **drift**: velocity decays from its speed toward 0 over `drift` (barely noticeable at cruise speed). In the accel phase the drift scales with the extra speed (§8.5). Then air (or Space flight if Space is held). The body swings back upright through the fall pose.
- **Fly-by punch (LMB, no carry, not in the accel phase):** spammable, one per press, no hold repeat, at most one every `flyPunchInterval`. Alternating hands, starting with the left: he rolls onto his side (about 70° bank), pulls the right fist back to his hip and bends the right knee up, and throws the left fist forward in a big fist-pump punch, like a sideways victory cheer. The next press mirrors it. Hit: a sphere of `flyPunchRadius` at `flyPunchReach` ahead along his velocity; launches along his velocity (angle from its pitch) with `landing: 'bounce'`. Zoom continues.
- **Contact:** each tick his path is swept against combatants (`combat.sweep`, radius = body radius + `pickupReach`). A combatant touched while a fly-by punch's strike is live takes that punch. Otherwise: in the accel phase it takes the charged punch (§8.5); not in the accel phase, he picks it up (§8.4). While carrying, contacts are ignored.

`mman.zoom`: tapTime 0.18 s · windup 0.1 s · windupDrag 12 1/s · zoomSpeed 34 m/s [15–80] · turnResponse 8 1/s · drift 0.12 s · flyPunchInterval 0.16 s · flyPunchReach 2.5 m · flyPunchRadius 2.4 m · flyPunchDamage 3 % · flyPunchBase 26 m/s · flyPunchLift 25° · flyPunchStun 0.35 s · flyPunchGrowth 23 m/s · pickupReach 1.1 m

### 8.2 Burst (RMB tap, no enemy targeted)
One fast dash toward the camera forward: velocity set to `burstSpeed` (faster than the zoom), held for `burstTime`, then decaying to the flight or fall speed over `burstDecay`. Pose: the zoom pose, snapped in and out. A sonic ring (`AirRings`) at the start. Cooldown `burstCooldown`. Works from ground, air and Space flight; from the ground it leaves along the camera's pitch (a downward pitch is lifted to 0).

`mman.burst`: burstSpeed 48 m/s · burstTime 0.16 s · burstDecay 0.25 s · burstCooldown 0.35 s

### 8.3 Flank (RMB tap at an enemy)
The heart of the self-rally: get behind the enemy, punch it back toward where you came from.
- **Target:** `aim.target` within `flankRange` with a clear line, else the visible enemy nearest the aim ray within `flankAssist`. None: a burst instead.
- **Path:** let `d` be the unit vector from his chest to the target's chest at the press, `B` the point `flankGap` past the target along `d`. Over `flankTime` he travels a half circle around the target, from his side to `B`, in the plane of `d` and the up vector (over the top; if `d` is within 20° of vertical, the plane of `d` and the camera's right). The path is **relative to the target's live position**, so he arrives behind it even while it flies. Collide-and-slide each tick: a wall ends the flank early where he stands.
- **The turn:** he arrives facing `−d`, 180° from his approach: from diagonally below he ends diagonally above, from directly above he ends directly below. He emits `camera:lookTurn` to the yaw and pitch of `−d`, with `camDelay` and `camTime`, so the camera follows a beat behind and the move stays easy to read.
- **Arrival:** his velocity matches the target's (capped at `matchMax`) and he hangs there with gravity 0 for `primeTime`: he is **primed**. Look: a speedster afterimage trail of 4–5 fading body ghosts along the arc, a whoosh of streaks, a sparkle.
- **Primed smash (LMB while primed):** a big straight right, full body. It aims at the flanked target's chest (not the camera, which may still be turning) if within `primeReach`, else the aim. Damage `smashDamage`, knockback `smashBase`/`smashGrowth` along that direction, `landing: 'bounce'`. Heavy impact effect and ``smashFreeze` (0.1 s).
- RMB held after arriving starts a zoom from rest (its windup) along the camera forward.
- Cooldown `flankCooldown` from arrival. Flanking is not allowed while carrying (a tap does nothing).

**The rally loop:** smash → the enemy flies → tap RMB at it (flank) → arrive behind it → smash it back → it hits the floor and bounces up (§3 floor bounce) → flank again.

`mman.flank`: flankRange 30 m · flankAssist 8 ° · flankTime 0.2 s · flankGap 2.2 m · matchMax 30 m/s · primeTime 1 s · primeReach 5 m · smashDamage 9 % · smashBase 20 m/s · smashGrowth 66.5 m/s · flankCooldown 0.3 s · camDelay 0.06 s · camTime 0.35 s

### 8.4 Carry
- **Pickup:** on a zoom contact (§8.1). The target gets a reel with `hold` = ∞, `pinned` and `follow` (§3): its point is a spot `carryReach` in front of his chest each tick. He keeps zooming at cruise speed. Look: the target's held in both arms in front of his chest, the superhero carry.
- **No accel phase while carrying:** the accel timer is held at 0 (§8.5).
- **LMB: launch punch.** Full body and purposeful: he lifts the enemy slightly with the left hand, twists his torso far back, drives the right fist through with his hips and a trailing-leg kick. On contact the reel clears and the enemy launches toward the camera forward: damage `launchDamage`, `landing: 'bounce'`. The launch speed ignores percent: his flying speed × `launchLead`, plus `launchLift` upward against their fall, so they stay just ahead and he can chain.
- **RMB release: the throw.** Zoom stops (with its drift) and he throws the enemy up and ahead: `throwAngle` above his horizontal facing, `throwSpeed` fixed launch, `throwDamage`. A two-handed overhead heave.
- **Ends** on launch punch, throw, heat vision's release (§9.3), meteor (§10.2), spike (§11.2), M-Man being hit, respawn, or the target's reset. Each clears the reel.

`mman.carry`: carryReach 1.1 m · launchDamage 7 % · launchLead 1.15 · launchLift 5 m/s · throwAngle 80 ° · throwSpeed 22 m/s · throwDamage 3 %

### 8.5 Accel phase and the charged punch
- After `accelDelay` of continuous zoom (not carrying, not lasering), he enters the **accel phase**: a sonic ring bursts off him, the streams thicken, and a glow builds on his fists.
- Speed: `v = zoomSpeed + (accelMaxSpeed − zoomSpeed) · (1 − e^(−t / accelTau))`, where `t` is time in the accel phase. Turning keeps the phase.
- **Charge:** `m = 1 + chargeGain · ln(1 + t / chargeHalf)`. It grows forever with a big falloff (about ×1.7 at 3 s, ×2.5 at 10 s, ×3.4 at 30 s, ×4.7 at 2 min, ×6.3 at 10 min), so laps of the arena are a real strategy without being overpowered.
- **Charged punch:** contact in the accel phase lands it. LMB instead starts a slow pitcher's wind-up (standing upright in mid-air: knee kick, right arm far back, `swingWindup`), the throw finishing at its end: connect within `perfectLeeway` of that and knockback is × `swingBonus` with a red impact; connect earlier and it is the ordinary one. After the punch he stops dead and hangs for the endlag. The camera sits square behind him through the phase. A countdown to the phase and the live charge show under the mouse widget, and sonic rings repeat through it. Damage `bigDamage · m`, knockback base `bigBase · m` and growth `bigGrowth · m`, plus `speedGain` m/s per m/s above `zoomSpeed`. Along his velocity (contact) or the aim (press), `landing: 'bounce'`.
- **Scaled, capped:** endlag `min(bigEndlag · √m, endlagMax)`, during which he hangs in the follow-through pose with no inputs; own hitstop `min(selfHitstop · m, hitstopMax)`; impact effect size `min(m, vfxMax)` (shockwave ring, flash, sparks, screen shake by the hit's damage, all capped). A miss still pays the endlag.
- After it the phase ends: speed resets to `zoomSpeed`, `t` to 0. If RMB is still held he keeps zooming (and the delay starts again).
- **Exit drift in the accel phase:** `min(drift + driftPerSpeed · (v − zoomSpeed), driftMax)`.

`mman.accel`: accelDelay 3 s · accelTau 6 s · accelMaxSpeed 70 m/s [30–120] · chargeGain 1 · chargeHalf 3 s · bigDamage 10 % · bigBase 18 m/s · bigGrowth 47.5 m/s · speedGain 0.3 · swingWindup 0.8 s · perfectLeeway 0.07 s · swingBonus 1.8× · accelCameraUp 0.5 m · bigHitstop 0.05 s · bigEndlag 0.6 s · endlagMax 1.4 s · hitstopMax 0.25 s · vfxMax 3 · driftPerSpeed 0.012 s per m/s · driftMax 0.8 s

## 9. 1: Laser eyes (`laser/`, hold)
### 9.1 The beam
- Pose: right index and middle fingers to his right temple, left fist on hip, head steady, a focused grin. The eyes glow; two thin red-white beams leave the eyes and merge within a metre into one beam.
- **Hitscan:** each tick, from the eye point along the aim to the nearer of the world and a combatant (as `aim.ts`), up to `laserRange`. A combatant on the beam takes a hit every `laserTick`: `tickDamage`, a fixed launch of `laserPush` along the beam, `laserStun` hitstun. A scorch glow and sparks where it lands.
- **Movement:** on the ground he can't move (velocity 0). In the air or Space flight he stops over `stopTime` and hovers (`mman.hover`: gravity 0). He can still turn the beam with the mouse.
- **No LMB** while lasering (the gate blocks `punch`).
- **Fuel:** `laserFuel` seconds, refilling at `laserRegen` per second after `regenDelay`; empty ends the beam, and it can't restart below `restartFuel`.
### 9.2 Laser and zoom
- RMB hold while lasering zooms as *plain flight*: no accel phase (its timer holds), no pickup (contacts are ignored), no fly-by punches. The beam points along the zoom (the camera forward).
- Starting the laser while already zooming: speed holds where it was, the accel phase and its `t` freeze, and when the laser stops he carries on in whatever zoom state he was in.
- Releasing RMB while lasering drifts to the hover.
### 9.3 Heat-vision hold (1 while carrying)
- The zoom stops over `grillStop` into the idle float pose. He holds the enemy out in front at chest height with both hands (the reel point), looks down into it and lasers it, smiling.
- It ticks `grillTickDamage` every `laserTick` for up to `grillTime` or until 1 is released.
- **Release:** his hands open, the beam keeps firing for `grillBlast` and blasts the enemy away along the beam (eyes to chest, so forward and down): `grillLaunchBase`/`grillLaunchGrowth`, `landing: 'bounce'`. Then the beam stops and a sparkle pops. Carry ends; RMB must be pressed again to zoom.

`mman.laser`: laserRange 60 m · laserTick 0.1 s · tickDamage 0.8 % · laserPush 3 m/s · laserStun 0.25 s · stopTime 0.15 s · laserFuel 4 s · laserRegen 1 · regenDelay 0.6 s · restartFuel 1 s · grillStop 0.25 s · grillTime 2 s · grillTickDamage 1.2 % · grillBlast 0.25 s · grillLaunchBase 18 m/s · grillLaunchGrowth 47.5 m/s · grillTick 0.1 s

## 10. 2: Meteor Dive (`meteor/`)
### 10.1 The dive (`mman.meteor`)
- **Start:** in the air, Space flight or zoom (any accel phase is lost). On the ground he first hops up at `groundHop` m/s and starts the dive at the apex *(provisional)*.
- **Windup** `windup`: he flips head-down, both fists together pointing at the floor, legs straight up, cape trailing straight up.
- **Dive:** straight down from `startSpeed`, accelerating at `accel` to `maxSpeed`, with a screwdriver spin about the vertical axis that speeds up with his speed. A white vapour cone and streams trail above him.
- **Impact** (`postMove` grounded): a ring of radius `radius + radiusPerM · fall` (capped at `radiusMax`), where `fall` is the height dived. Everything in it is knocked upward: `damage + damagePerM · fall` (cap `damageMax`), `upBase`/`upGrowth` knockback at `upAngle`. A shockwave, a dust ring and a crater flash scaled by the fall.
- **Landing:** a superhero landing (one knee down, one fist on the floor, head up) for `kneel`; LMB, RMB and Space cancel it after `cancelAfter`, so he can chase what he launched.
- Cooldown `cooldown` from impact.
### 10.2 Dragging a carried enemy
- The carried enemy stays pinned under his fists through the dive.
- On impact it's slammed into the floor, not knocked up: the reel clears and it launches straight down at `dragSlamSpeed` with `landing: 'stick'` and `dragDownTime` hitstun, `dragDamage`. Others in the ring still go up.
- **Combo:** Sky Breaker spike (§11.2) → Meteor Dive onto the bounce → they fly up → flank.

`mman.meteor`: groundHop 14 m/s · windup 0.12 s · startSpeed 20 m/s · accel 90 m/s² · maxSpeed 70 m/s · radius 4 m · radiusPerM 0.15 m · radiusMax 9 m · damage 8 % · damagePerM 0.1 % · damageMax 14 % · upBase 16 m/s · upGrowth 38 m/s · upAngle 85 ° · kneel 0.22 s · cancelAfter 0.08 s · cooldown 3 s · diveLook 48 ° · diveLookTime 0.2 s · dragSlamSpeed 40 m/s · dragDownTime 1.2 s · dragDamage 12 %

## 11. 3: Sky Breaker (`skyBreaker/`, airborne only)
### 11.1 The stop
- **Airborne only** (air, Space flight, zoom, burst, flank prime). On the ground the press does nothing and the tray reads "—".
- **Windup** `windup`: both hands thrown up above his head, back arched, legs together. His velocity decays to 0 at `stopRate` through the windup.
- **Burst** at the end of the windup: an air burst around him that scales with the speed `s` he had at the press: radius `min(radius + radiusPerSpeed · s, radiusMax)`, outward push and damage likewise (§tuning), each hit along the line from him with `landing: 'bounce'`. Outside zoom it's further scaled by `airScale` (weaker). A big expanding air ring, a ring of streaks and a dust ripple on any nearby floor.
- **Flip:** a big front flip over `flipTime` with gravity 0, arms tucking then opening, cape whipping round. Then air (or Space flight if held).
- Zoom and its accel phase end. No drift. Cooldown `cooldown`.
### 11.2 The spike (carrying)
- Same windup, but deeper: his back bends far backward with the enemy raised overhead in both hands (`spikeWindup`).
- Instead of tucking into the flip, he swings both fists clasped together (a double-fist hammer) down through the enemy: the reel clears and it launches straight down at `spikeSpeed + spikeSpeedGain · s`, `spikeDamage`, `landing: 'bounce'`. His legs kick up straight in a V in front of him on the contact, showing the size of the spike, held for `spikeHold`. The burst fires as well.

`mman.skyBreaker`: windup 0.07 s · stopRate 60 1/s · radius 5 m · radiusPerSpeed 0.12 m per m/s · radiusMax 14 m · push 8 m/s · pushPerSpeed 0.4 · pushMax 30 m/s · damage 2 % · damagePerSpeed 0.12 % per m/s · damageMax 12 % · airScale 0.5 · flipTime 0.4 s · cooldown 2.5 s · spikeWindup 0.14 s · spikeSpeed 40 m/s · spikeSpeedGain 0.3 · spikeDamage 10 % · spikeHold 0.25 s · spikeLook 48 ° · spikeLookTime 0.2 s

## 12. 4: Music Man (`music/`, hold)
- **Allowed** on the ground, in the air and in Space flight. Not while zooming, carrying, flanking, lasering, diving, sky-breaking or dodging, and LMB doesn't punch while he plays.
- **Look:** a red electric guitar (an original design: offset body, white pickguard, long neck, chrome bridge and tuners; `GuitarView.ts` from boxes, a `Prop` slung low across his hips) pops in with a twirl. He strums with his right arm (a big windmill strum every 4th beat), fingers the neck with his left, sways his shoulders side to side and bounces on the beat (`bpm`), head bobbing, grinning. The cape bounces too.
- **Notes:** music-note glyphs (instanced quads, a few colours) burst out in all directions over a sphere around him on each beat, travelling out to the radius and fading. Stunned targets get small notes circling their heads (M-Man's own VFX, reading his stun list).
- **Stun:** every `pulse`, every combatant within the radius takes `damage` with a near-zero fixed launch (stopping it where it is) and `stun` hitstun. Radius: `groundRadius` on the ground, `airRadius` airborne.
- **Movement:** a temporary profile (`useTuning`): run and sprint at `groundSpeed` on the ground; in Space flight `airSpeed`, a tad faster. No dodge.
- **Limits:** plays up to `maxTime`; the cooldown `cooldown` starts at release.

`mman.music`: bpm 132 · pulse 0.45 s · damage 1 % · stun 0.7 s · groundRadius 9 m · airRadius 5.5 m · groundSpeed 2.8 m/s · airSpeed 3.4 m/s · maxTime 6 s · cooldown 5 s · notesPerBeat 12 [0–32] (presentation)

## 13. Action rules (`actionRules.ts`)
| Entry | Blocks | Runs |
|---|---|---|
| `punch` | `music` | a ground or air stroke |
| `zoom` | `punch`, `dodge`, `music` | windup, zoom, drift |
| `flank` | `*` except `skyBreaker`, `meteor` | the flank path; priming allows LMB through zoom's claim |
| `carry` | `flank`, `music`, `dodge` | while carrying |
| `laser` | `punch`, `music`, `dodge`, `flank` | while the beam fires |
| `meteor` | `*` | windup to the end of the kneel's cancel window |
| `skyBreaker` | `*` | windup to the end of the flip or spike hold |
| `music` | `punch`, `zoom`, `flank`, `laser`, `meteor`, `skyBreaker`, `dodge` | while playing |
| `charged` | `*` | the charged punch's endlag |
- `busy` is `['mman.dodge']`. Being launched (`combat.launch`) cancels everything, drops a carry and stops the music.

## 14. HUD (`hud.ts`, `icons.ts`)
- **Tray:** LMB "Punch" (in zoom "Fly-by"; primed "Smash"; carrying "Launch"; accel "Big ×2.4", the live charge) · RMB "Zoom" (accel "Accel 3.2 s"; carrying "Throw") · 1 "Laser" with fuel as its bar (carrying: "Heat") · 2 "Meteor" with cooldown · 3 "Sky Breaker" with cooldown, "—" on the ground (carrying: "Spike") · 4 "Music" with its time left and cooldown.
- **Tags:** ACCEL, CARRYING, PRIMED, LASER, MUSIC.
- **Hints:** Shift reads "Dodge" (roll direction by WASD); in zoom Shift and Ctrl read "Locked".
- The theme keeps the existing gold-on-purple decor in `definition.ts`.

## 15. Open questions and provisional decisions
1. Space flight speeds (16, Shift 19) and ground speeds (8, 11) (§4).
2. The slide's lounging look (§6.2).
3. Dodges have no charges, only a short cooldown, so the back-roll brake can be used repeatedly in the air (§6.5).
4. Air punches scale gravity to 0.2 so air combos keep him up (§7).
5. Every M-Man punch uses the floor bounce (§7, §8). Alternative: only the smash, launch, charged punch and spike.
6. The flank arcs over the top of the target, and a wall ends it early (§8.3).
7. Flanking is not allowed while carrying (§8.3).
8. Zoom slides along walls and keeps its accel phase (§8.1, §8.5).
9. The charged punch's damage is unbounded (log growth); only its look, endlag and hitstop are capped (§8.5).
10. Heat vision ends the carry and needs a fresh RMB press to zoom again (§9.3).
11. The laser has fuel (§9.1).
12. Meteor on the ground hops first (§10.1); Sky Breaker on the ground does nothing (§11.1).
13. The Sky Breaker spike bounces off the floor (§11.2), where the Meteor drag sticks (§10.2).
14. Music Man has a 6 s limit and a 5 s cooldown (§12).

## 16. Tests
Sim tests (the existing harness) per task:
- **Movement:** no air jump; Space hold flies at the new speed and Shift adds the boost; the other fighters' sections are untouched.
- **Dodge:** direction picked relative to the camera (forward, back, left, right); facing never changes; the back roll zeroes forward speed and, airborne, vertical speed; the dodge returns to flight with Space held; the core roll and air roll states aren't registered.
- **Punch:** a tap jabs once; a hold loops 1→6→1 with the table's timings; contact on the strike's last tick; one hit per stroke; own hitstop holds his velocity; air strokes scale gravity.
- **Bounce (shared):** a `'bounce'` launch into the floor rebounds with `bounceKeep` and at least `bounceMinUp`, once; `'stick'` and plain launches behave as before; the other fighters' tests pass.
- **Zoom:** a tap bursts and a hold zooms after the windup; zoom follows the camera; no dodge or sprint; release drifts then falls; fly-by punches alternate and respect the interval.
- **Flank:** arrival is `flankGap` past the target on the far side of its *live* position, facing `−d`, in `flankTime`; from below ends above; a wall ends it early; `camera:lookTurn` carries `−d`'s yaw and pitch; the primed smash hits along the target direction; the prime expires.
- **Carry:** contact without LMB picks up; the target follows the hand point and never enters a wall; the accel timer stays at 0; LMB launches along the aim; release throws at 80°; a hit on M-Man drops the target.
- **Accel:** starts at `accelDelay`; speed follows the curve; `m` follows the log formula (pure test); the charged punch fires on press or contact, scales damage and caps endlag; the phase resets after it; exit drift scales and caps.
- **Laser:** hitscan stops at walls; ticks at `laserTick`; ground velocity 0; air hover holds Y; no punches; zoom while lasering never picks up or accelerates; the accel state resumes after; fuel empties and refills; heat vision ticks, then blasts along the beam.
- **Meteor:** impact radius and damage scale with fall and cap; others go up; a carried target sticks; the kneel cancels after `cancelAfter`; the ground press hops first.
- **Sky Breaker:** velocity reaches 0 by the burst; the burst scales with speed and `airScale`; nothing on the ground; the spike launches straight down with bounce.
- **Music:** pulses stun within the ground and air radii only; movement speeds; refused in zoom and carry; the limit and cooldown.
- **Other fighters:** Spidass, J Christ, George and 4V4T4R sims pass unchanged.

Presentation tests in the style of the existing pose tests: the idle has one knee bent and one leg straight; strafing rolls the body toward horizontal with the head on the move side; the back-roll exit is an X (hands and feet far from the centre line); the cape's lift rises with speed; the zoom pose has both fists ahead of the head; the fly-by punch alternates which fist is forward.
