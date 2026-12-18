# J Christ rework (phase 7)

Character 02. Phase 7 reworks J Christ's look, his book and flask play, Breakdance, Surf Mode and the Holy Sword. `phase-7-roadmap.md` builds this spec.
- **This doc is the as-built J Christ kit.** Part I (§1–§14) is the phase 7 rework, updated to what was built. Part II (§15 onward) is the shared systems it runs on, merged from the old kit doc (the action gate, movement profiles, props, damage values).
- Everything lives in `fighters/jchrist/`. No shared extension is planned (§3). Spidass, George and 4V4T4R don't change in code, tuning or feel.
- **Reuse first.** Every new look starts from an existing model, pose, action or effect (§3 lists them). A new model is built only where nothing fits: the wings, the two bottles and the fountain.
- Each section ends with its tuning: `key default`, with a range in brackets when it isn't 0 to about 3× the default. Every section is fighter-scoped (`jchrist.<id>`). Values marked *(was x)* change an existing default.
- *(provisional)* marks a recommendation for playtesting, not settled design. §14 lists them all.

**Identity rules (unchanged, and they bind every new effect):**
- Affectionate slapstick. No crucifixion imagery, blood or wounds.
- **No cross inside a circle or ring**, anywhere, in the model, an effect or the HUD. The new halo, the holy ring, the pound's halo ring and the orbiting orbs must never frame a cross shape. Rings lie flat on the ground or float above his head; the cross on the gold bottle is never encircled.

**Feel.** Floaty and divine on his feet, heavy-looking but light-playing with the sword: every sword move has a big anticipation and follow-through in the *pose*, but its sim contact comes as early as before and its recovery can be cancelled by jump or roll.

## 1. Input map

**Slots swap: 1 is now Surf, 4 is now Ascend and the sword.**

| Input | Normal | Sword drawn (after 4) |
|---|---|---|
| LMB tap | throw the book on a loop in front of him (§6.1); again: recall | chop; more presses queue up to 3 (as built) |
| LMB hold | the book stops at the far point of its loop and hovers (§6.2) | chops loop 1→2→3→1 and speed up while held (§9.4) |
| RMB | throw the flask (holy or wine) (§5) | ground: spinning top (§9.5) · air: vertical front-flip spin |
| 1 | Surf Mode for 20 s; again: get off (§8) | ground: Sword Throw and superman dive (§9.7) · air: Holy Slam (§9.6) |
| 2 | Water to Wine: toss, clap, catch (§5.2) | same |
| 3 hold | Breakdance on the ground; in the air, a T-pose spin into the windmill on landing (§7) | Toss (§9.8) |
| 4 | Ascend and draw the sword (§9) | stow the sword |
| Space (2nd) | cloud jump with wings (§4.3) | sword mode jumps higher (§9.3); a sprint jump charges orbs |

```ts
abilities: {   // order matters: the sword claims 1 and 3 before Surf and Breakdance see them
  d4: () => new AscendAbility(),
  d3: () => new BreakdanceAbility(),
  d1: () => new SurfAbility(),
  d2: () => new WaterToWineAbility(),
  primary: () => new BookAbility(),
  secondary: () => new FlaskAbility(),
},
```
- While the sword is drawn, `AscendAbility` claims `d1` and `d3` every tick (as it already claims `primary` and `secondary`), so Surf and Breakdance never see those presses.
- Tuning sections keep their ids (`jchrist.ascend`, `jchrist.surf`); only their labels change to "Surf Mode (1)" and "Ascend and sword (4)".
- New module ids: none. New movement states: `jchrist.swordSlam`, `jchrist.swordDive`, `jchrist.swordPound` (§9). `jchrist.breakdance` gains an air phase (§7).

## 2. What changes, at a glance
| Area | Change |
|---|---|
| Idle, crouch | praying: palms together, head slightly bowed (§4.1) |
| Run, sprint | rides a small nimbus cloud with a halo, arms open in welcome (§4.2) |
| Double jump | wings unfold and flap, plus the existing cloud (§4.3) |
| Flask | gold holy-water bottle with a cross; a real wine bottle; splashes become fountains that also hit upward (§5.1) |
| Water to Wine | toss the bottle up, clap overhead (the swap), catch (§5.2) |
| Book | starts out to his right and flies a circle in front of him; much bigger; skims floors, stops dead at walls (§6.1) |
| Hovering book | standable; spins slower; holy water grows it (very large cap), wine spins it faster; long blade shape (§6.2) |
| Breakdance | a real windmill; many more pages and a sweeping hit; pages scale with the book; usable in the air (§7) |
| Surf (now 1) | bigger board, a holier ring, no arm-up fall pose, sprint-jump backflip (§8) |
| Sword (now 4) | 1.5× bigger, heavy two-hand carry, higher jumps, air charge pose, orbs, accelerating held combo with a slam line, spinning top and air flips, Holy Slam, throw and dive, toss and pound (§9) |

## 3. Fit with the existing systems

**Reused as is**
| System | Used for |
|---|---|
| `ProceduralRig`, `ActionLayer`, `Pose`, sockets, `JCHRIST_POSES`, `JCHRIST_ACTIONS` | every new pose and action. Extend these files; split them when they pass ~300 lines |
| `CloudEffect` (`vfx/cloud.ts`): its instanced puff sphere and material | the nimbus under his feet, the spinning top's cloud. Factor the puff geometry and material out once and share them |
| `SurfRider`'s root lift (`rider.lift`) | the cloud-ride lift: one combined lift value on the rig root |
| `AscendAura` (`vfx/ascendAura.ts`) | the halo glow, the orbs' motes, the sword's charge glow |
| `SwordView`, `LightBlade`, `SwordTrail`, `swordSwing.ts` (`SwordPose`, `sampleSwing`, `brace`) | every sword stroke, the carry, the charge pose. New strokes are new `SwordPose` keys, not a new system |
| `Prop` (held, free, hidden) | the flask toss, the thrown sword, the tossed sword |
| `Splash` (`vfx/Splash.ts`) | the fountain splash grows out of it |
| `vfx/Shockwave`, `vfx/EnergyParticles`, `HitSparks`, `ExplosionFlash` | slam, pound and holy rings; orbs; impacts |
| `Projectiles` (`look: 'sheet'`, `'hidden'`) | pages, the slam line's travelling hit |
| `TemporaryBox` (`fits`, `place`, `remove`) | the standable hovering book (§6.2) |
| `overlayTuning` + `MotorApi.useTuning` | the sword profile and the spinning-top profile (§9.3, §9.5); Surf already uses this |
| `ActionGate`, `ButtonClaims`, `Cooldown`, `AbilityStatus` | rules (§10), the sword's key takeover, the HUD |
| `CombatWorld.forEachInRadius`, `dealHit`, `damageCover`; `blastDamage`; `distanceToSegment` | every new hit |

**Shared extensions:** none planned. If a task finds it needs one, it adds the smallest change that works, keeps the other fighters exactly as they are, and notes it as a deviation in the roadmap.

**Remote players.** The sword's draw, spin, chop and stow already replay on remote presenters through `ability:used` (see `RemoteFighters`, `effectProtocol`, `remotePresenterSections`). Every new `ability:used` variant in this doc must replay the same way, in the same task that adds it. Remote players see the look; the sim stays local.

**Files near the limit.** `JChristPresenter.ts` is 265 lines. T89 moves the cloud ride, halo and wings into their own files (`vfx/CloudRide.ts`, `vfx/Wings.ts`) before adding to it, and later tasks keep the presenter a thin dispatcher.

## 4. Body language and movement looks

### 4.1 Idle and crouch: prayer
- Palms pressed together in front of the sternum, fingers up, elbows relaxed against his sides; head tilted down about 0.25 rad; shoulders soft.
- A slow 4 s breath: chest rises 0.02 m.
- The book is held flat between his palms' heels and his chest, spine down. The flask hangs at his right hip from a cord (the flask `Prop` held at a fixed hip offset from the chest frame while idle, blended in and out over 0.15 s).
- The existing idle page-turn fidget is removed.
- **Crouch** keeps the same arms and head; only the legs bend (the core crouch legs).
- Any action (`upper` mask) overrides the arms and blends back to prayer.

### 4.2 Run and sprint: the nimbus
When his ground speed passes `rideMinSpeed`, the run and sprint poses become a cloud ride. It's **presentation only**: the capsule, speeds and collisions don't change.
- **Cloud:** a small, dense nimbus under his feet, built from the shared puff spheres: an oval of 9–12 puffs about 1.1 × 0.7 m, plus a curling tail of 5 shrinking puffs streaming back from it (`rideTail` long), like a storybook travelling cloud. Puffs bob independently. While sprinting, small puffs shed from the tail and fade.
- **Lift:** the rig root rises `rideHeight` over `rideBlend` (added to the surf lift, never on top of the board). A gentle bob of `rideBob` at `rideBobRate`.
- **Pose:** standing upright, feet together on the cloud, knees soft. Arms open in a welcoming T: upper arms about 15° below horizontal, forearms slightly forward, palms up and forward. Head up. Robe hem and mantle stream back (existing `streamMantle`). Sprint leans 10° forward and opens the arms 10° wider; run is upright.
- **Halo:** a thin gold ring (torus, emissive) `haloHeight` above the head, `haloSize` radius, fading in with the cloud and out when he stops. It's horizontal and empty: nothing is ever drawn inside it.
- Leaving the ground (jump, fall), the cloud dissolves into a few puffs left in the world (the `CloudEffect` burst) and the halo fades over 0.2 s. Landing at speed brings them straight back.
- Slide, roll, Breakdance, Surf and the sword's own moves hide the cloud and halo.

`jchrist.cloudRide` (presentation): rideMinSpeed 1 m/s · rideHeight 0.35 m [0–1] · rideBlend 0.15 s · rideBob 0.04 m · rideBobRate 1.5 Hz · rideTail 1.2 m [0–3] · haloSize 0.2 m · haloHeight 0.28 m · haloGlow 1 [0–3]

### 4.3 Double jump: wings
The cloud jump keeps its cloud and its `cloudLift` action, and gains wings.
- **Model** (`vfx/Wings.ts`, new, pooled, one pair): two feathered wings mounted at the shoulder blades, either side of the cross on his back. Each wing is a three-joint chain (shoulder, elbow, wrist) carrying three rows of instanced feather quads: white, the longest primaries tipped gold. Span `wingSpan` fully open.
- **Motion** over `wingTime`: unfold from folded behind the back (first 15 %), `wingFlaps` strong downstrokes timed with the lift (the first downstroke on the jump tick), then fold back (last 25 %) and fade out over `wingFold`. Feathers lag the bones slightly on each stroke.
- A few loose feathers drift down from the first downstroke and fade (instanced, capped at 8).
- Not while surfing (the board trick plays instead, as built) or in sword mode (§9.3 has its own jump looks).

`jchrist.wings` (presentation): wingSpan 2.6 m [1–4] · wingTime 0.55 s · wingFlaps 2 [1–4] · wingFold 0.25 s · wingFeathers 8 [0–16]

## 5. Flask (RMB) and Water to Wine (2)

### 5.1 Bottles and fountains
Gameplay of both modes stays as built (`jchrist.holyWater`, `jchrist.wine`) except the new fountain hit (below).

**Holy water bottle** (`props.ts`, `LatheGeometry`): a gold ampulla. A teardrop body about 0.16 m tall, a short neck, a round gold stopper. Metallic gold (`#f2c14e`, low roughness, faint emissive). A raised plain Latin cross on both faces. A thin band of glowing cyan liquid shows at the neck.

**Wine bottle:** a real Bordeaux bottle about 0.3 m tall: straight cylindrical body, rounded shoulders, long neck, a burgundy foil capsule over the cork, a cream label with a thin gold border on the front. Dark green glass, slightly translucent, with the burgundy liquid line visible inside.

Both bottles tumble end over end in flight as now. The prop swaps model at the Water to Wine clap (§5.2).

**Fountain splash.** On burst, instead of the flat splash:
1. A puddle disc spreads on the ground under the burst point (or on whatever surface it hit) to 0.6 × `splashRadius`, then fades over `puddleLife`.
2. A fountain column shoots up from it to `fountainHeight` in 0.15 s, with a crown of droplets that arc out and fall back into the puddle. It sustains for `fountainTime`, then collapses.
3. Holy: white-cyan water, sparkles riding up the column. Wine: deep burgundy, thicker, slower droplets, a darker puddle.
- **Hit:** the splash now tests a vertical cylinder: radius `splashRadius`, from 0.5 m below the burst point up to `fountainHeight` above it. Damage falls off with horizontal distance only (`blastDamage`). A target inside the inner half of the radius is launched at `fountainLaunchAngle` instead of `splashLaunchAngle`, so the column throws airborne enemies upward.
- Built on `Splash.ts` (pooled; the instanced droplets already exist). Visual only beyond the hit: the puddle isn't a surface patch.

Added to both flask sections (one schema): fountainHeight (holy 5 m, wine 3.5 m) [0–12] · fountainTime (holy 0.6 s, wine 0.9 s) · fountainLaunchAngle (holy 80°, wine 75°) [0–90] · puddleLife (holy 1.2 s, wine 1.8 s)

### 5.2 Water to Wine: toss, clap, catch
- **Sim:** the mode still changes on the press tick (unchanged), with `toggleCooldown`. New: the gate entry `toggle` runs for `toggleAnimTime` and blocks `flask` (the bottle is in the air). Rule in §10.
- **If a bottle is in his hand** (an `upper` action over locomotion, `full` when idle):
  1. 0–25 %: a flick of the right wrist tosses the bottle straight up; it rises about 1.2 m above his head, flipping end over end (the `Prop` goes free; its path is a pure function of the action time).
  2. 25–55 %: both hands sweep up and clap above his head at 45 %. On the clap: a gold sparkle burst between his palms, and the bottle swaps model and liquid colour (holy ↔ wine) with a short gold flash.
  3. 55–100 %: the bottle falls; he catches it in the right hand at about 85 % (the `Prop` blends back to `handR`) and lowers it.
- **If no bottle is in hand** (between throws): the clap only, with the sparkle. The next bottle appears in the new mode.
- Works on the ground, running, sliding and in the air. A launch, roll or Breakdance cancels the animation; the bottle then snaps back to the hand with the existing 0.12 s blend.

`jchrist.waterToWine`: toggleCooldown 0.4 s · toggleAnimTime 0.6 s [0.2–1.5]

## 6. Book (LMB)

### 6.1 The loop throw
- **Launch:** from the left-hand proxy, as built. The book starts heading **to his right**: the aim direction `A` (with pitch) turned by `bookLaunchYaw` toward his right `R` (horizontal, from facing).
- **Path:** a circle in the plane spanned by `A` and `R`, turning left. With launch yaw 90° the circle's centre is `bookReach / 2` ahead along `A`, its far point is `bookReach` ahead along the aim, and it comes back round to the throw point. Aiming up or down tilts the whole loop, so it can be thrown anywhere.
  - Each tick: rotate the velocity about the plane's normal by `bookSpeed / (bookReach / 2) × dt` radians. The outward leg lasts one full turn: `π × bookReach / bookSpeed` (derived, not a tunable). `bookCurve` and `bookOutTime` are removed.
  - The loop is anchored where it was thrown. If he has moved, the existing `back` phase brings it the rest of the way home.
- **Size:** the book grows from 1 to `bookMaxScale` over `bookGrowTime`, as built, but much bigger. Its shape is **long, not wide** (§6.3).
- **Surfaces (no bouncing):**
  - **Floor or ceiling** (hit normal |y| > 0.5): the book doesn't stop or turn back. It skims: held at its radius off the surface, the velocity's component into the surface removed, re-normalised to `bookSpeed`, and the loop continues with the world-up axis as its turning axis.
  - **Wall** (|y| ≤ 0.5): it stops dead at the contact point. No reflection. Then: hover if LMB is held (§6.2), else `back`, starting from rest and reaching `bookReturnSpeed` over `bookRestartTime`.
  - `back` still ignores the world, as built.
- **Hits:** as built, once per target per phase, using the book's long hit shape (§6.3).

### 6.2 Holding it out (hover)
- **Hold LMB** past `bookHoldTime` during the throw: the book flies its loop up to the far point (straight ahead at `bookReach`) and stops there. If it is already past the far point, or a wall stops it, it hovers where it is. Release LMB: it comes home (`back`), as built. Breakdance also keeps it out, as built.
- **Spin:** flat and horizontal, about the vertical, at `bookHoverSpin` *(was 12)* plus the wine boost. Hits: everything inside its disc (§6.3), once per half turn per target (both ends of the blade), so a faster book hits more often. `bookHoverRehit` is removed.
- **Standable:** while hovering, a flat `TemporaryBox` platform sits at the book: a square inscribed in its disc (side `bookPlatformShare` × the disc's diameter), `bookPlatformThickness` thick, not rotating. Anyone can stand on it, including J Christ (landing on it refills his jumps like any ground). It's placed only where `fits()` says no character overlaps it; it's re-placed when the book's size changes; it's removed the tick the book leaves hover, and on respawn. The book's own casts and the flask test (below) ignore it.
- **Flasks hit the book.** `FlaskAbility` tests each of its flying flasks every tick against the hovering book's disc: if this tick's step crossed the disc's plane within its radius (or passed within its thickness), the flask bursts there instead of passing through. The splash and fountain happen as usual (the fountain rises from the book), plus:
  - **Holy water:** `blessing` += 1. The book's size multiplier is `1 + bookBlessGrow × blessing`, capped at `bookBlessMax`; it eases to the new size over 0.25 s. Its hit shape and platform grow with it.
  - **Wine:** the spin boost += `bookWineSpin`, with the total spin capped at `bookHoverSpinMax`.
  - Blessing and boost last while the book is out. Catching it or respawning resets both *(provisional)*.
- **Pages from the hovering book** come from Breakdance (§7.3).

### 6.3 Shape and hit area
- The flying and hovering book keeps the model's width but stretches its long axis by `bookLength`: the model scales `scale` across and `scale × bookLength` along. A big book reads as a long, sweeping blade when it spins.
- **Hit area:** a flat disc around the book: radius = half its stretched length, thickness `2 × bookRadius × scale`. While flying, the disc is tested every tick; while hovering, per half turn as above.
- Size reference at the defaults: max size 10 × length 2.5 → about 7 m long and 2.8 m wide. At the blessing cap, ×6.

### 6.4 Tuning
`jchrist.book`: bookSpeed 38 m/s · bookLaunchYaw 90° [0–135] · bookReach 16 m [4–40] · bookMaxScale 10 *(was 6)* [1–20] · bookGrowTime 0.35 s · bookLength 2.5 × [1–5] · bookRadius 0.35 m · bookRestartTime 0.15 s · bookReturnSpeed 42 m/s · bookReturnTurn 540 °/s · bookReturnTime 1 s · bookShrinkDistance 10 m · bookCatchRadius 0.9 m · bookDamage 7 % · bookReturnDamage 4 % · bookBaseKnockback 9 m/s · bookKnockbackGrowth 0.9 · bookLaunchAngle 35° · bookSpin 3 rev/s · bookHoldTime 0.2 s · bookHoverSpin 3 rev/s *(was 12)* · bookHoverSpinMax 14 rev/s [3–40] · bookWineSpin 1.5 rev/s · bookBlessGrow 0.5 × · bookBlessMax 6 × [1–20] · bookPlatformShare 0.7 [0.3–1] · bookPlatformThickness 0.2 m · bookHoverDamage 3 %

Removed: bookCurve, bookOutTime, bookHoverRadius, bookHoverRehit.

## 7. Breakdance (3)

### 7.1 The windmill
A real b-boy windmill replaces the flat back spin. One cycle per revolution of `windmillRate`, driven by the same spin angle the sim uses (`timeInState × windmillRate × 2π`), so pages still leave where his legs point:
1. **0–35 %, back:** on his upper back, hips lifted, legs in a wide V sweeping overhead.
2. **35–50 %, shoulder roll:** he rolls onto the near shoulder; the far arm tucks under his chest.
3. **50–75 %, chest:** chest-down, hips high, the near hand pushes off the floor beside his chest (the "turtle" push) as the legs whip round behind.
4. **75–100 %, back again:** he rolls across the other shoulder onto his back.
- The body rolls about its own spine in step with the legs' circle: the rig's `spin` carries the roll, `tilt` carries the circle. The legs trace a cone, never stiff; the head stays tucked to the chest.
- The book: in hand, it's clamped open against his chest by the left forearm and pages spray from it. If it's out, both hands do the pushes.
- The flask tucks at the hip as built. Getting up (`breakdanceUp`) blends out of whichever part of the cycle he's in.

### 7.2 In the air
- 3 is now allowed in the air (not during a roll, air roll or any sword state). He holds a **T-pose**: arms straight out, legs together and straight, and spins 360° about the vertical at `airSpinRate`, firing pages and sweeping (§7.3) as on the ground.
- Gravity is scaled by `airSpinGravity`; WASD drifts with normal air control. Jump and roll are ignored.
- **Landing** with 3 still held: straight into the windmill, the spin angle continuous (the sim keeps one running angle across the phases). Releasing 3 in the air ends it into `air`; the cooldown starts as on the ground.
- `pose()` returns `jchrist.breakdanceAir` in the air phase.

### 7.3 Pages and the sweep
Two sources, one rule set:
- **From him** (book in hand): pages every `pageInterval` *(was 0.06)* along the spin angle, as built.
- **From the hovering book** (book out, §6.2): pages leave from the book's blade ends in its own spin direction, `pagesPerTurn` per book revolution, at most `pageMaxRate` a second. So a wine-boosted book sprays faster. Page speed × (book spin ÷ `bookHoverSpin`), at least 1×.
- **Page size** scales with the book: `pageRadius` × the book's blessing multiplier (from him: × 1). The sheet's drawn size matches.
- **Sweep:** pages alone can miss, so each tick also sweeps the arc the source turned through this tick: targets within `pageSweepReach` (× the blessing multiplier for the book) of the source, inside that arc, take `pageSweepDamage`, each at most once per `pageSweepRehit`. Line-tested against solids. It runs while pages fire, on the ground and in the air.

`jchrist.breakdance` (changes and additions): pageInterval 0.03 s *(was 0.06)* · pageRadius 0.4 m *(was 0.25)* · pageLifetime 0.8 s · pagesPerTurn 8 [1–24] · pageMaxRate 60 /s [10–120] · pageSweepReach 4.5 m [0–15] · pageSweepDamage 1 % · pageSweepRehit 0.25 s [0.05–1] · airSpinRate 2 rev/s [0.5–5] · airSpinGravity 0.8 × [0–1.5]

## 8. Surf Mode (now 1)
Behaviour as built, on slot 1. Changes:
- **Bigger board:** the board's scale blends from 1 (cross) to `boardScale` (board) with the morph. The cross on his back stays its current size. Rider lift accounts for the thicker board.
- **Holy ring:** the gold ring flash (heavenly 360 and the mount's touchdown) becomes a holy ring: a flat gold ring at deck height expanding to 3 m, 12 soft light rays fanning out along it, a brief white glow under the board and sparkles rising and fading over 0.5 s. It's only spawned when the morph is at least 0.9, so it never surrounds a cross.
- **No arm-up fall pose:** while riding, airborne poses (`jump`, `fall`, `doubleJump`) keep the surf stance instead of the soaring pose.
- **Sprint-jump backflip:** a ground jump with sprint held while riding plays a backflip instead of the kickflip: the board stays level under him and he flips 360° backward above it, rising to `backflipHeight` off the deck at mid-flip and landing back on it at `backflipTime`. Presentation only (the jump physics is unchanged).

`jchrist.surf` (additions, presentation): boardScale 1.5 × [1–2.5] · backflipTime 0.6 s · backflipHeight 0.5 m

## 9. Ascend and the Holy Sword (now 4)
Ascend's rise, the draw, the stow and the sword's hit rules stay as built, except as below.

### 9.1 Keys while drawn
| Key | Ground | Air |
|---|---|---|
| LMB | chops; hold to loop faster (§9.4); the first chop out of a sprint is an uppercut | the strike slam (§9.6) |
| RMB hold | spinning top (§9.5) | vertical front-flip spin (§9.5); Shift while flipping drives him down |
| 1 | Sword Throw and superman dive, level and forward (§9.7) | Holy Slam (§9.6) |
| 3 | Toss, wound up (§9.8) | Toss as a third jump, no windup |
| 4 | stow (clears the charge and the profile) | same |
| 2 | blank ("-"); its press is claimed | same |

### 9.2 The sword itself
- 1.5× bigger: `swordScale` scales the blade, guard and grip in `SwordView`/`LightBlade`. `swordReach` *(was 3.65)* follows.
- **Heavy look, light play.** Every stroke and special: anticipation, overshoot and a dragging follow-through in the pose; hitstop and camera shake on impacts (existing combat hitstop; the camera shake already used by other fighters, if present, else a small rig-root shake). Sim contact times stay short, and every recovery can be cancelled by jump or roll.
- **Sprint carry:** at sprint (not run), he carries the sword in both hands at his right hip, the blade angled back and down behind him on the right, the tip about 0.3 m off the ground. The torso leans 20° forward and twists right; the arms bounce a little behind the stride (a 0.06 s damped lag) so it looks heavy. Occasional sparks where the tip passes closest to the ground. Run keeps the built guard. A new `SwordPose` key, `CARRY`.

### 9.3 Sword mode movement and the charge
- **Profile:** on draw, `motor.useTuning(swordSet)`; on stow or respawn, `useTuning(null)`. `swordSet = overlayTuning(base, { air: { jumpVelocity, airJumpVelocity, gravity } })` built once at init. Higher, hangier jumps leave time for the charge pose.
- **Ascend** rises higher too: `ascendRiseSpeed` and `ascendDuration` *(changed below)*.
- **Air charge pose:** airborne in sword mode with no attack or special running, after 0.1 s he blends into the charge: sword raised overhead in both hands, blade pointing back and down behind him, back arched, knees bent with the shins trailing behind. The module accumulates `airCharge` 0..1 over `slamChargeTime` (sim) while in this pose; the blade's glow follows it. Landing, a chop or a spin resets `airCharge` (not the orbs).
- **Orbs (sprint jump):** a ground jump in sword mode with sprint held and ground speed ≥ 0.8 × sprint speed gets `swordSprintBoost` extra upward speed and the **charge**: 8 glowing gold orbs on three tilted orbits around him (`AscendAura` motes and `EnergyParticles`), with a faint hum of light. They last until he next touches the ground: a Holy Slam (§9.6) or the Holy Slam or the strike (§9.6) consume them for a bigger hit; RMB air flips keep them; landing any other way pops them in a small harmless sparkle. A Slam is still possible after an air flip.
- Status tag: CHARGED while the orbs are up.

### 9.4 LMB: the heavy combo
- **Presses** queue chops as built (up to three).
- **Holding LMB** keeps chaining: after the 3rd stroke the combo loops to the 1st. Each stroke's duration is `chopTime` × its stage factor ÷ `speed`, where `speed` = 1 + (`chopSpeedMax` − 1) × `ramp`, and `ramp` rises at 1/`chopRampTime` per second while held. Releasing finishes the current stroke; `ramp` resets when the follow-up window lapses.
- **Strokes, exaggerated** (new `LOAD`/`FINISH` keys in `swordSwing.ts`; contact stays at phase 0.5):
  1. **High left to low right:** the sword loads high over his left shoulder, body coiled and up on the back foot; it cuts down across to low right, the tip nearly touching the ground, the body fully twisted through, front knee deep.
  2. **Rising backhand:** from low right back up to high left over the head (as built, with a bigger arc and a hop of the back foot).
  3. **Overhead slam:** both arms fully extended overhead, up on his toes, a 30 % anticipation; then a fast downward slam into the ground about 2.5 m in front; knees drop deep; the blade bites the ground and rebounds slightly.
- **Out of a sprint** the first chop is a lunging uppercut instead: from the low sprint carry, deep into a lunge (`sprintChopLunge`), the blade rising up through the front. Quick (`sprintChopSpeed`) but he hangs after it (`sprintChopLag`), and it hits harder (`sprintChopPower`). It counts as chop 1 of the combo.
- **Slam impact (stroke 3, grounded):** at contact, a ground impact at the tip (`slamImpactDamage` within `slamImpactRadius`), plus a **slam line**: a travelling ground hit running straight ahead along his facing at `slamLineSpeed` for `slamLineLength`, `slamLineWidth` wide, hitting each target once (`slamLineDamage`, launched up and forward). It follows the ground (a hidden projectile kind with no gravity whose height snaps to the ground probe each tick) and stops at a wall. VFX: a gold crack and a row of light-and-dust bursts racing along the line. In the air, stroke 3 has no impact (as built).

### 9.5 RMB: spinning top and air flips
- **Ground:** he spins like a top. He hovers `spinHover` on a small nimbus (the §4.2 cloud, smaller), legs together, feet pointed down, the sword held out level in both hands. The body wobbles like a top: a `spinWobble` tilt that precesses at a third of the spin rate.
  - **Movement:** `motor.useTuning(spinSet)` while spinning on the ground, `swordSet` again after. `spinSet = overlayTuning(swordSet, { ground: { runSpeed, sprintSpeed, groundAccel, sprintAccel, groundDecel, groundTurnGrip } })` with getters that read the live ramp: fast, low grip, slidey.
  - **Ramp:** the spin rate rises from `spinRate` to `spinRateMax` over `spinRampTime` while held, and the top speed from `spinRunSpeed` to `spinTopSpeed` with it.
- **Air:** RMB held in the air spins the sword vertically: he grips it in both hands and front-flips continuously at `flipRate` (ramping like the spin), the blade sweeping a vertical circle in front of, over and under him. Hits: targets within `swordReach` whose offset from the plane of his facing is under 1 m, once per flip each. Gravity × `flipGravity`.
- **Transitions:** leaving the ground while spinning (a jump or walking off) turns the top into flips over `flipBlendTime`: the rig's spin axis slerps from vertical to his right axis while the angle keeps turning, so the motion is continuous. The hit test switches at the blend's midpoint. Landing while flipping with RMB held blends back to the top the same way.
- Orbs survive flips (§9.3). Spin and flips end on release, as built.

### 9.6 In the air: Holy Slam (1) and the strike (LMB)
One movement state, `jchrist.swordSlam`, with two kinds. One of either per airtime; both are allowed during Ascend's rise (it ends the rise). A press made while the toss or the dive still holds the sword waits for the catch, however long, then fires.
1. **Hang** `slamHang`: a short flash in the charge pose (it flows straight from the jump charge).
2. **Dive:** at `slamDiveAngle` off vertical (the 1 slam, 30°) or `strikeDiveAngle` (the strike, 55°) toward his facing, starting at `slamDiveStart` × `slamDiveSpeed` and accelerating by `slamDiveAccel`. He stabs with the sword vertical in front of him (1) or holds it back for the strike.
3. **1, Holy Slam impact:** damage `slamDamage` × (1 + `slamChargeBonus` × `airCharge`), radius `slamRadius`, ×`slamOrbBonus` with the orbs. A gold shockwave ring, dust, a pillar of light and a light trail on the dive. Then he kneels with the point in the ground (`slamKneel`, jump or roll cancels after `slamKneelLock`).
4. **LMB, the strike:** the sword stays in the charge position through the dive and makes one arc over the top, from behind his back, over his head and down in front, finishing in the third stroke's pose in the last 0.5 s before the ground (so a high dive holds it back longer). Impact like the ground slam: `slamImpactDamage` and radius, then the gold slam line along his facing. Everything scales with the drop: × (1 + `airSlamBonus` × height / `airSlamHeight`), and × `slamOrbBonus` with the orbs. Its ring, dust and sparks grow a lot with the fall (to 4.5× the sparks from 20 m up). No pillar.

### 9.7 1 on the ground: Sword Throw and superman dive
One movement state, `jchrist.swordDive`, with three phases:
1. **Windup** `throwWindup`: a heavy spear throw: weight on the back leg, the body coiled, the arm cocked far back. He brakes to a stop.
2. **Throw:** the sword (a fighter-local entity, `ascend/ThrownSword.ts`) flies level and forward along his facing (the aim's height is ignored: 3 is the way up) at `swordThrowSpeed`, no gravity, for up to `swordThrowRange`. Thrown out of a sprint it goes `throwSprintRange` × farther and is `throwSprintScale` × bigger. It hits each target once (`swordThrowDamage`), then hangs where it stops.
3. **Charge** `diveDelay`: a deep crouch, still, the arms swept back.
4. **Dive:** a superman dive straight at the sword at `diveSpeed`, no gravity, steering to its current position; his body hits each target once (`diveDamage`). **Catch** within 1.2 m, leaving at `diveExitSpeed`. A blocked dive or one longer than `diveMaxTime` sends the sword back to his hands. Cooldown `swordThrowCooldown` from the throw.

### 9.8 3: Toss
A movement state, `jchrist.swordPound` (the name stayed). The pound dive, its impact and the halo ring were removed at Checkpoint 4: 3 is for height, the slams are 1 and LMB.
- **Ground:** a windup `tossWindup`, then the sword is thrown up and he leaps after it (vy `poundJump`, `poundForward` along his facing), hangs a moment at the apex with the sword overhead.
- **Air:** no windup; a third jump: vy = max(vy, `poundAirHop`) and the `poundForward` push. The arc just goes on over the top into the normal air state: no stop at the apex.
- The sword goes straight into the charge pose when it ends. Cooldown `poundCooldown` from the press.

### 9.9 Tuning
`jchrist.ascend` (changes): ascendRiseSpeed 22 m/s *(was 18)* · ascendDuration 0.9 s *(was 0.7)* · swordReach 5.5 m *(was 3.65)* [2–9]

`jchrist.sword` ("Holy Sword (4)"; every default is in `ascend/swordTuning.ts`, which is authoritative):
- **Model and profile:** swordScale 1.5 · swordJumpVelocity 14 · swordAirJumpVelocity 14 · swordGravity 13 · swordSprintBoost 2.5 · slamChargeTime 0.5
- **Combo:** chopRampTime 3 · chopSpeedMax 1.8 · chopMoveScale 0.5 (held-chop move speed) · slamImpactRadius 2.5 · slamImpactDamage 10 · slamLineLength 9 · slamLineSpeed 30 · slamLineWidth 1.6 · slamLineDamage 7 · slamLineLaunch 9
- **Sprint uppercut:** sprintChopSpeed 0.55 × · sprintChopLag 0.4 s · sprintChopLunge 2.5 × · sprintChopPower 1.6 ×
- **Spin and flips:** spinRateMax 4 · spinRampTime 2 · spinRunSpeed 11 · spinTopSpeed 17 · spinAccel 30 · spinDecel 4 · spinTurnGrip 45 · spinHover 0.25 · spinWobble 8 · flipRate 1.5 · flipRateMax 3 · flipGravity 0.85 · flipBlendTime 0.2 · flipDamage 5 · flipDownSpeed 28
- **Slams:** slamHang 0.05 · slamDiveSpeed 40 · slamDiveAccel 80 · slamDiveAngle 30° · strikeDiveAngle 55° · slamDiveStart 0.75 · slamDamage 14 · slamRadius 5 · slamChargeBonus 0.5 · slamOrbBonus 1.5 · slamKneel 0.35 · slamKneelLock 0.12 · airSlamHeight 14 · airSlamBonus 1.5
- **Throw and dive:** throwWindup 0.45 · swordThrowSpeed 45 · swordThrowRange 16 · swordThrowDamage 9 · diveDelay 0.35 · throwSprintRange 1.6 · throwSprintScale 1.6 · diveSpeed 34 · diveDamage 6 · diveExitSpeed 10 · diveMaxTime 1 · swordThrowCooldown 2
- **Toss:** tossWindup 0.3 · poundJump 16 · poundForward 8 · poundAirHop 13 · poundCooldown 3

The existing chop, finisher and spin damage keys stay in `jchrist.ascend`.

## 10. Action rules
Additions to `actionRules.ts` (§3 of the old kit for the rest):
| Entry | Blocks | Runs |
|---|---|---|
| `toggle` | `flask` | for `toggleAnimTime` after a Water to Wine press |
| `swordSpecial` | `*` | Holy Slam and strike, Sword Throw and dive, Toss, from start to the end of their landing |
- `sword` keeps blocking `book`, `flask`, `breakdance` and `surf`.
- The three sword states refuse interruption (`canBeInterrupted` false) until their landing phase, and ignore jump, dodge and slide intents except as stated.
- `busy` stays `['roll', 'airRoll']`.
- Breakdance may now start airborne (§7.2); it still needs `gate.allows('breakdance')`.

## 11. Animation and VFX summary
| Trigger | Look | § | Built from |
|---|---|---|---|
| idle, crouch | prayer | 4.1 | new poses in `poses.ts` |
| run, sprint | nimbus, halo, welcoming arms | 4.2 | `CloudEffect` puffs, `AscendAura` glow |
| air jump | wings + `cloudLift` + cloud | 4.3 | new `Wings.ts`; existing action and cloud |
| flask burst | fountain and puddle | 5.1 | `Splash.ts` |
| 2 | toss, clap, catch | 5.2 | new action; `Prop` free path |
| book | long blade, loop, hover platform | 6 | `BookView` scaled; `TemporaryBox` |
| 3 | windmill; air T-pose spin | 7 | new poses; rig `spin` + `tilt` |
| surf | big board, holy ring, backflip | 8 | `CrossBoard`, `SurfRider`, `surfTricks` |
| sword | carry, charge, strokes, top, flips, slam, throw/dive, toss/pound | 9 | `SwordPose` keys, `SwordView`, `Shockwave`, `EnergyParticles` |

Budget: everything pooled; at most 8 loose feathers, 12 nimbus puffs + 5 tail puffs, 3 fountains at once, 1 slam line, 1 halo ring, 8 orbs. Hold about 60 FPS with a max-size spinning book spraying pages.

## 12. HUD
- **Tray:** 1 Surf, 4 Ascend (icons move with them).
- **Sword drawn:** 1 reads "Throw" on the ground and "Slam" in the air; 3 reads "Toss" with its cooldown; 4 reads "Stow"; 2 reads "-". LMB shows the combo stage and, once the combo has sped up, the speed ("Chop 1 ×1.4"). RMB reads "Spin" on the ground and "Flip" in the air.
- **Book:** LMB's label shows the blessing while it's out ("Hover ×3"). The spin boost tints the tile toward burgundy.
- **Tags:** CHARGED (orbs), HOLY SLAM, DIVE, TOSS, SPINNING, plus the existing ones.
- **Hints:** Shift and Ctrl read "Locked" during the sword's states (the air spin does not change them: hints come from movement states).

## 13. Tests
Sim tests (the existing harness) per task:
- **Slots:** 1 surfs, 4 draws, 4 again stows; while drawn, 1 and 3 never start Surf or Breakdance.
- **Book:** the loop's far point lies `bookReach` along the aim (level and pitched); the outward leg ends near the throw point; floor contact skims (no `back`, height held); a wall stops it with zero velocity and no reflected component; hold stops it at the far point; the platform appears only when nothing overlaps it, supports a character, grows with blessing and vanishes on release and respawn; a holy flask crossing the disc bursts there and grows it, capped; a wine flask raises the spin, capped; catching resets both.
- **Flask:** the fountain hits a target 4 m above the burst point inside the radius and misses one outside it; the toggle blocks a flask throw for `toggleAnimTime`.
- **Breakdance:** starts in the air; the spin angle is continuous across landing; the sweep hits a target the pages miss, once per rehit; pages from the hovering book come faster with a faster book and are bigger with blessing.
- **Sword:** the profile swaps on draw and back on stow and respawn; a sprint jump gets the boost and the orbs, which pop on landing and survive an air flip; a held LMB loops 1→2→3→1 with strokes getting shorter; stroke 3 on the ground spawns the slam line that hits each target once and stops at a wall; the top's speed ramps; flips hit in the vertical plane only; the Slam scales with `airCharge` and orbs; the throw-dive catches the sword and never teleports (wall and timeout cases); the Toss throws him up (a third jump in the air) and no longer pounds; a strike pressed mid-toss waits and fires.
- **Other fighters:** Spidass, George and 4V4T4R sims pass unchanged.

Presentation tests in the style of the existing pose tests: prayer palms meet; the welcoming arms are near horizontal; the windmill's body roll follows the spin angle; the backflip returns him to the deck.

## 14. Open questions and provisional decisions
1. Blessing and wine boost reset when the book is caught (§6.2). Alternative: keep them for a few seconds after the catch.
2. Standing on the hovering book refills his jumps like any ground (§6.2).
3. Enemies can stand on the book too, and take its hits while there (§6.2).
4. The book's damage doesn't grow with blessing; only its size does (§6.2).
5. The fountain's hit reaches 5 m (holy) up (§5.1).
6. The Holy Slam has no cooldown, one per airtime (§9.6).
7. The cloud ride is presentation only; his run speed doesn't change (§4.2).
8. Water to Wine still swaps on the press tick; only the look waits for the clap (§5.2).

---
# Part II: shared systems
Merged from the pre-phase-7 kit doc. Anything about a move that Part I describes is superseded by Part I.

## 15. Shared extensions
J Christ is the second fighter, so a few things move into shared code (`architecture.md` §4's rule of thumb). Each extension below is needed for him; Spidass ignores the ones he doesn't use.

| Extension | Where | Why |
|---|---|---|
| `ActionGate` and `FighterDefinition.actions?: { rules, busy, busyExempt? }`; `AbilityContext.gate` | `fighters/ActionGate.ts` | One declarative table for which moves block which (§3), instead of booleans spread across modules. Without `actions`, the gate allows everything, so Spidass is unchanged (he keeps his `busy.ts`). |
| `AbilityContext.module<T>(id): T \| undefined` | `createFighter.ts` | Lets modules read each other's state: the flask needs Water to Wine's mode, and Breakdance needs to know the book is in hand. Read it at use time, never cache it at init. |
| `AbilityModule.reset?()`, called by `Fighter.respawn` | `fighters/types.ts` | Respawn must undo transformations and props: the surf overlay, the cross, a book in flight. |
| `MotorApi.useTuning(set \| null, { refill? })`; `motor.tuning` becomes the active set; `motor.baseTuning` | `movement/MovementMotor.ts` | A temporary movement profile (Surf Mode). On a swap, `airJumpsLeft` and `airRollsLeft` are clamped to the new set's maximums, or refilled with `refill: true`. `reset()` swaps back to the base set. `AbilityContext.movement` stays the base set. `Game.ts` closures that capture `motor.tuning` must read it live. |
| `overlayTuning(base, layer)` | `movement/tuningOverlay.ts`, tested | Builds that profile once. Each section is `Object.create(base.section)` with getters for the overridden keys, so the overrides read their own live section and everything else falls through to the live base values. Nothing is allocated per tick. |
| Namespaced pose ids: `PoseId = CorePoseId \| \`${string}.${string}\`` | `movement/types.ts` | A fighter's states return their own poses (`jchrist.ascend`). The shared `POSES` keeps the core ids, and a presenter maps the rest. |
| Socket `'back'` and an optional `getSocketFrame(name, pos, quat): boolean` | `CharacterPresenter`, `ProceduralRig` | Props need the socket's orientation as well as its position. |
| `Prop` | `presentation/Prop.ts` | Held, free and hidden props with blended hand-offs (§5). |
| `blastDamage` | `combat/blast.ts` (moved from `spidass/webBomb/`) | The flask splash uses the same falloff. Only Spidass's import path changes. |
| `ProjectileKind.look?: 'sheet' \| 'hidden'` and `tint?: number` | `combat/Projectiles.ts`, `vfx/ProjectileView.ts` | Pages are flat spinning sheets. The flask projectile is hidden, because the flask prop itself flies (§5). |
| `AbilityStatus.icon?`, `tint?`, `timer?`, `hold?`; `Fighter.jumpPips()` | `fighters/types.ts`, `ui/` | Dynamic HUD indicators (`gui.md` §18). |
| A Fighter picker in the F1 panel | `debug/panel/` | A choice of registry ids that saves the selection and switches fighters in place. The character-select screen is also available at startup and on Esc. |

## 16. Action rules
**Who blocks what.** It's split by kind:
- **Moves that own the body's movement** are movement states (`jchrist.ascend`, `jchrist.breakdance`). They ignore jump, dodge and slide intents, and refuse interruption through `canBeInterrupted`.
- **Hand and prop moves** ask the gate. A module calls `gate.allows(action)` before it starts, then `gate.begin(action, onCancel?)` and `gate.end(action)` around its lifetime.

```ts
// fighters/ActionGate.ts (shared)
interface ActionRule {
  blocks: readonly string[] | '*';   // may not start while this runs ('*': every other action)
  cancels?: readonly string[];       // ended, through their onCancel, when this starts
}
class ActionGate {
  allows(action: string): boolean;   // nothing running blocks it, and the motor state isn't in `busy`
  begin(action: string, onCancel?: () => void): void;
  end(action: string): void;
  isRunning(action: string): boolean;
}

// fighters/jchrist/actionRules.ts
export const JCHRIST_RULES = {
  breakdance: { blocks: '*' },
  sword:      { blocks: ['book', 'flask', 'breakdance', 'surf'] },   // until stowed
  ascend:     { blocks: ['book', 'flask', 'breakdance', 'surf'] },   // startup and rise only
  surfMount:  { blocks: ['book', 'flask', 'ascend', 'breakdance'] },
  surfing:    { blocks: ['ascend', 'breakdance'] },
  bookOut:    { blocks: ['breakdance'] },
  flaskOut:   { blocks: ['flask'] },                                 // in flight or refilling
};
```
`busy` (roll, air roll) blocks every action except those in `busyExempt` (`toggle`). The book's recall isn't a gate action, so it works anywhere.

**The matrix.** ✓ starts; ✗ is ignored; *waits* starts as soon as it's allowed if the key is still held.

| Running ↓ · starting → | Book | Flask | Ascend | Toggle (2) | Breakdance | Surf (4) | Jump · dodge · slide |
|---|---|---|---|---|---|---|---|
| nothing (idle, run, air, slide) | ✓ | ✓ | ✓ | ✓ | ✓ (ground or slide) | ✓ | ✓ |
| roll, air roll | ✗ | ✗ | ✗ | ✓ | waits | ✗ | motor rules |
| book out | LMB recalls | ✓ | ✓ | ✓ | waits | ✓ | ✓ |
| flask out | ✓ | ✗ | ✓ | ✓ | ✓ | ✓ | ✓ |
| Ascend startup and rise | ✗ | ✗ | 1 stows the sword and ends the rise | ✓ | ✗ | ✗ | ✗ |
| Sword drawn after the rise | chop | spin | 1 stows the sword | ✓ | ✗ | ✗ | normal movement, jump and air roll end recovery |
| Ascend recovery after stowing | ✓ | ✓ | ✗ (cooldown) | ✓ | ✗ (airborne) | ✓ | jump and air roll end it |
| Breakdance | ✗ | ✗ | ✗ | ✗ | — | ✗ | ✗ (slow drift only) |
| Surf mount | ✗ | ✗ | ✗ | ✓ | ✗ | — | ✓ |
| Surfing | ✓ | ✓ | ✗ | ✓ | ✗ | 4 gets off | ✓ (4 jumps) |

**Input during a lock.**
- Presses are dropped, not queued, as for Spidass.
- A held 3 *waits*. The motor's jump buffer still works when a state ends. The sword can queue chops while drawing or attacking.

**Endings.**
- Surf's expiry (§10) never cuts a jump short.
- Breakdance and Ascend hand over to `ground` or `air`, whichever fits.
- Respawn calls every module's `reset()`:
  - the book is back in hand;
  - the flask is full (its mode is kept);
  - Surf ends at once, with the overlay removed and the cross on the back;
  - the sword, spin and queued chops are cleared, with the cross restored to his back;
  - running states are dropped;
  - cooldowns keep running.

## 17. Movement
**Profile.** Definition overrides, through the existing sections, so they show in the F1 panel as J Christ's General movement, Jumping, Sliding and Rolling:

| Section | Values (Spidass's for comparison) |
|---|---|
| ground | runSpeed 7.5 (9), sprintSpeed 15 (28.2), groundAccel 55, sprintAccel 18, groundDecel 40, groundTurnGrip 70 (94), reverseAngle 140, rotationSpeed 720 |
| air | gravity 14 (18), fallGravityMultiplier 1.3 (2), jumpCutGravityMultiplier 2, maxFallSpeed 30 (90), jumpVelocity 10 (8.8), maxAirJumps 1, airJumpVelocity 15 (17.6), airJumpRedirect 0.8, airJumpBoost 1, airAccel 40, airControl 0.75, airFriction 0.4, coyoteTime 0.14 |
| slide | slideEntryBoost 6 (15), slideBoostMaxSpeed 18, slideFriction 3 (3.5), slideSteering 30, slideMaxDuration 1.8, slideExitSpeed 6, slideJumpVelocity 11, slideJumpBoost 3 |
| roll | rollSpeed 24, rollDuration 0.24, rollSteering 40, airRollSpeed 22, airRollDownSpeed 3 |

The result: a ground jump peaks at about 3.6 m in 0.7 s and falls gently. A slide glides farther but starts with less burst. An air roll barely dives.

**Soaring jump (presentation).** His `jump` pose is a flying pose: one arm straight up, the other down along his side, torso tilted forward about 15°, legs trailing together. His presenter maps the core `jump` and `fall` poses to its own; physics is untouched.

**Cloud double jump.**
- **Sim:** the core air jump, unchanged, with his `airJumpVelocity`.
- **Presentation:** on `movement:airJumped` while not surfing:
  - no flip. He plays a `cloudLift` action instead: knees up, arms spread, then a stretch upward.
  - A cloud spawns at his feet, in world space. A pooled ring of soft white puffs (instanced spheres) swells over `cloudBurstTime`, then drifts apart and fades over `cloudDuration`.
  - It's an effect only, with no collider.

`jchrist.cloud` (presentation): cloudBurstTime 0.12 s · cloudDuration 0.7 s · cloudSize 1.3 m · cloudPuffs 10 [4–24] · cloudDrift 0.8 m/s

## 18. Props and transformations
Three props are real objects that leave him and come back. They are never invisible projectiles.

**`Prop` (`presentation/Prop.ts`, shared, render only).** An `Object3D` in one of three modes:
- `held(socket, offset, rotation, blendTime)`: follows a presenter socket frame. Entering from anywhere blends position, rotation and scale over `blendTime`, so a catch never pops.
- `free()`: its world transform is set each frame by whoever owns it (from sim state, interpolated).
- `hidden(fadeTime)`, and `show(fadeTime)` to scale it in again.

It reads sim state and events only. Sim code never touches it.

**Sockets.** `handL`, `handR` and the new `back`: the chest joint, 0.18 m behind, tilted for the diagonal strap. Each comes from `getSocketFrame` (position and rotation).

**Book.**
- Sim: the `Book` entity (§6) owns its position, velocity, scale and phase.
- View: held in `handL`, cover out, while in hand. While out, it's free, flat and spinning, at the sim's scale. The catch blends into `handL` over 0.12 s.

**Flask.**
- Sim: `FlaskAbility` owns the projectile it threw (§7).
- View:
  - held in `handR`;
  - free while its projectile flies (hidden in `ProjectileView`, so the flask itself is what flies), tumbling end over end;
  - hidden at the burst, then shown again in the hand with a small sparkle when the refill ends.
  - Its liquid colour follows the mode (§7).

**Cross and board.** One object, `CrossBoard` (`fighters/jchrist/CrossBoard.ts`), shaped by `setMorph(m)`, m 0..1:
- **m = 0, cross:**
  - an upright beam 1.6 × 0.14 × 0.1 m, and a crossbar 0.9 m long, one third down;
  - wood brown, with two darker grain strips;
  - held at `back` by a rope strap drawn across the chest.
- **m = 1, board:**
  - the crossbar splits in two, and each half rotates 90° to lie along the beam's sides;
  - the beam flattens and widens (to 0.5 × 1.7 × 0.06 m) and its ends taper;
  - a gold rail line glows along the edge.
- **In between:** a pure `crossBoardShape(m)` gives every part's transform, and it's tested (the ends match both shapes; it's continuous). A gold glow peaks at m = 0.5.

The cross never jumps from his back to his feet. The view moves it through the §10 sequence, and back again on exit.


## 19. Damage values (defaults; all tunable)
| Move | Damage | Notes |
|---|---|---|
| Sword combo | 8 %, 8 %, 16 % | stronger launch on the third hit |
| Sword spin | 5 % | per pass |
| Book, out | 7 % | knockback along its travel, 35° |
| Book, back | 4 % | knockback toward him |
| Holy water splash | 6 % at the centre, ×0.5 at the rim | 3.5 m |
| Wine splash | 11 % at the centre, ×0.6 at the rim | 6 m, slower flask |
| Breakdance page | 1.2 % each | about 16 a second |

## 20. Tests
- **Pure:** `overlayTuning` (overrides are live, the rest falls through live, nothing is copied); `crossBoardShape` (its ends and continuity); the page jitter (deterministic, within the spread); `ActionGate` (blocks, `*`, cancels, busy states).
- **Sim** (the motor harness, as in `abilities.sim.test.ts`):
  - his jump peaks higher and lands later than Spidass's, and Spidass's values are untouched;
  - the book comes back to a moving catch point, never teleports, hits once per phase, and a wall sends it back;
  - holy and wine differ in speed and splash radius;
  - Ascend cancels horizontal speed, rises, stops at a ceiling and hands over to `air`;
  - Breakdance spawns pages only while held, and its locks clear on release;
  - Surf gives four jumps, expiry in the air waits for landing or the grace, and respawn restores the base profile.
