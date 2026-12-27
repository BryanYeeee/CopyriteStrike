# F&J

Character 06. Two characters played at once: **F**, a swordsman in a white hooded cap with a backpack, and **J**, a stretchy, shape-shifting dog. This is the target spec for phase 9 (`docs/phase-9-roadmap.md`); T145 turns it into the as-built doc. "Finn" and "Jake" in the user's words are F and J here and in code.

- Everything lives in `fighters/fnj/` except the shared extensions in §3. The other five fighters don't change in code, tuning or feel.
- **The fantasy.** You play both at the same time. Every attack is a pair: the one you control strikes, and the other strikes half a beat later from a different angle. Think of a two-climber platform-fighter team for the delay, and of swapping whips mid-combo for the skill.
- **Three layers of play**, each growing out of the last:
  1. Hold LMB, with an RMB now and then. This must flow and feel good on its own.
  2. Swap swords for reach, buffs and situations (§8).
  3. Time the swap to the partner's **big attack**, which sets the enemy up for the *next* sword (§7.4).
- **Where the effort goes.** LMB, RMB and the sword swap are the kit. Spend the polish there: timing curves, contact frames, whole-body poses, and how the two bodies answer each other. 3 and 4 are set pieces: readable and reliable.
- Each section ends with its tuning: `key default`. Sections are fighter-scoped (`fnj.<id>`). Every number is a starting point.
- *(provisional)* marks a choice the user hasn't made. §17 lists them all.

## 1. Input map

| Input | F leads | J leads |
|---|---|---|
| WASD, Shift, Ctrl | run, bouncy sprint, slide, roll, for both (§6) | same |
| Space | jump; in the air, J's hand launches F (§6.3) | same |
| LMB (hold) | F's sword combo, J answering (§7–§9) | J's stretchy flurry, F answering with his sword (§10) |
| RMB | the active sword's move (§9) | the active shape's move, J's big attack by hand (§10) |
| 1 | swap to J: the camera turns, nobody moves (§5) | swap to F |
| 2 | next sword: grass → night → demon → grass (§8) | next shape: ball → hammer → bat → ball |
| 3 | Aww Yeah punch (§11) | Launch F (§13) |
| 4 | The Suit (§12) | Blue Form (§14) |

**Pairs.** Sword and shape always change together, whoever leads:

| Pair | F's sword (model in `swords.ts`) | J's shape |
|---|---|---|
| `grass` | Grass sword (`Green`) | spiky ball |
| `night` | Night sword (`Purple`, the one with the eye) | grab and hammer |
| `demon` | Demon blood sword (`Red`) | baseball bat |

The gold sword (`Gold`) keeps its model but leaves the rotation. Every life starts on `grass` with F leading.

```ts
abilities: {   // order matters: earlier modules claim later slots
  d1: () => new Duo(),            // leader, formation, partner body; runs first every tick
  d4: () => new Forms(),          // the Suit or Blue Form; claims every other slot while it runs
  d3: () => new Special(),        // Aww Yeah punch or Launch F
  d2: () => new Arsenal(),        // the active pair and the swap
  secondary: () => new HeavyMove(),   // RMB: dispatches on leader and pair
  primary: () => new Combo(),     // LMB: the beat
},
passives: [() => new HandVault()],
capabilities: { sprint: true, slide: true, roll: true, airRoll: true },
actions: { rules: FNJ_RULES, busy: ['roll', 'airRoll'] },
```

## 2. What changes from the first build
**Kept:** F's, gold J's and blue J's rigs in `look.ts`; the four sword models in `SwordView.ts`; the stretch-and-swell punch in `DuoPresenter`; `constrain` (the partner stays on this side of walls and stands on slopes); the shared damage meter; only the leader can be hit; the portrait and the Tab framing.

**Removed:**
- The 0.46 s walk-past switch. Switching is now a camera turn (§5).
- `Flank` and automatic circling. The partner now holds a fixed 45° lane, which circling contradicts.
- Gold in the sword rotation, and blue J on key 2 (blue is now key 4).
- The `duo` section's shared reach and damage. Each sword and shape has its own.

`duo.sim.test.ts` tests the removed behaviour. Rewrite those cases with the task that replaces them. Keep the ones that still hold: allies are spared, cover blocks, a launch cancels, both face together, the Tab framing.

## 3. Fit with the existing systems

**Reused as is**
| System | Used for |
|---|---|
| `ProceduralRig` (`aim`, `swell`, `straighten`, `mount`), `ActionLayer`, `SwordTrail`, `HitSparks`, `Shockwave` | every pose, stretch, slash and impact |
| `MotorSnapshot.attachPoint` | the partner's feet for rendering and remote players. Publish it **every tick** (today it is null in formation) |
| `MotorApi.teleport(p, true)`, `resizeBody`, `face` | the leader swap (§5) |
| `camera:lookTurn` event | the 45° camera turn on a swap |
| `cameraShift()` with `centred`, `cameraScale()` | the pivot fix (§4.3), J's lower view, the Suit's pull-back |
| `Reel` (`hold`, `pinned`, `follow`) | every grab, pull and placement: snare, hammer, flail drag, blue's arms. `dealHit` clears a reel, so deal the hit first and set the reel after it |
| `PressGesture` | grass RMB tap or hold |
| `overlayTuning` + `useTuning` | the Suit's movement profile, slowed charging and aiming |
| `ActionGate`, `ButtonClaims`, `Cooldown`, `AbilityStatus` | rules (§15), takeovers, the HUD |
| `DinoModeAbility` / `TransformState` (George) | the pattern for the Suit's phases, room check and retry. Copy the pattern, not the code |
| `AvatarFlightState` (4V4T4R) | the pattern for Blue Form's flight |

**Shared extensions** (each in the task that first needs it; other fighters must play exactly as before)
| Extension | What | Task |
|---|---|---|
| Curse | `EffectKind` gains `'curse'`. Its magnitude is a stack count. Every `interval` it deals `stacks · combat.curseDamage` through `damagePercent` (ability `'curse'`). In `CombatWorld.dealHit` the launch speed is multiplied by `1 + stacks · combat.curseKnockback`, for hits from anyone, but not when `fixedLaunch` is set. Add the kind to `CombatEffects` (periodic), `protocol.ts` validation and the `CURSED` status tag | T129 |

`combat` (common) gains: curseDamage 0.25 % per stack · curseKnockback 0.06 per stack.

**`view/Tendril.ts` (F&J only): build this once and reuse it.** A tapered tube along a cubic curve: preallocated geometry, about 20 rings of 6 sides, vertices rewritten in place. Inputs: start, end, two control points, radius along the length, colour, and optional thorns (small cones that follow the rings). It draws the grass whip, the snare, the giant grass arm, the arm to the spiky ball, the grab arm and blue's five arms. Straight punches keep using the rig's own stretch.

**Remote players.** Every `ability:used` variant replays on remote presenters, in the task that adds it. Persistent looks (`fnj.pair`, `fnj.form`) go in `effectProtocol.ts`'s `lookKey`, replacing `fnj.sword`. Reels aren't synchronised in shared lobbies (as with M-Man's carry): record it and move on.

**Folder layout**
```
fighters/fnj/
  definition.ts  actionRules.ts  hud.ts  icons.ts  tuning.ts
  duo/       Duo.ts  formation.ts (pure)  PartnerBody.ts  HandVault.ts  VaultState.ts
  combo/     Combo.ts  beat.ts (pure)  strokes.ts (tables)  targeting.ts  bigs/ (ball, hammer, bat, F's)
  arsenal/   Arsenal.ts  pairs.ts
  heavy/     HeavyMove.ts  Snare.ts  Haste.ts  Cleave.ts  BallSpin.ts  Hammer.ts  Bat.ts
  special/   Special.ts  DoublePunch.ts  LaunchF.ts  launchPath.ts (pure)  Parasol.ts
  forms/     Forms.ts  suit/  blue/
  view/      DuoPresenter.ts (thin dispatcher)  FView.ts  JView.ts  poses.ts  faces.ts  Tendril.ts  SwordView.ts  look.ts …
```
Folders appear with their first files. Keep files to about 300 lines. Pure math gets Vitest tests.

## 4. Formation

### 4.1 Slots and lanes
- The **leader** is the motor: its capsule, facing and velocity. The **partner** is a point with a yaw, owned by `PartnerBody`. It has no capsule and can't be hit.
- The leader faces forward. The partner's **lane** points `laneAngle` (45°) outward: J's lane is 45° to F's **right**; F's lane is 45° to J's **left**. Together they cover a wide front, so holding LMB feels like an area attack.
- **The slot is symmetric, so a swap moves nobody.** With spacing `D` and lane angle `θ`, the partner stands `D·cos(θ/2)` to the side and `D·sin(θ/2)` behind the leader. At the defaults that is 1.57 m across and 0.65 m back. (The user asked for F to be exactly Spidass's height, 2.05 m; J is 1.3 m. `F_HEIGHT` in `formation.ts` sizes both.) Seen from J, F is at the mirror image of the same offset. Derive both from `D` and `θ`; never tune them separately.

```
        F's front            J's lane (45° right)
            ↑                ↗
            F
                  J                 swap = the camera turns 45° right onto J.
                                    F is now 45° to J's left. Neither has moved.
```

### 4.2 Moving together
- **Standing or attacking:** the partner faces along its lane.
- **Running:** both face the way they run. The partner's outward angle fades out as speed goes from 1 to 4 m/s and back in as they stop, over `fanTime`.
- **Turning:** the partner doesn't swing rigidly on the end of a stick. It runs to its slot at up to `catchUp` m/s with its own stride and turn, so a quick turn reads as J scampering round. Beyond `leash` it snaps to the slot.
- In the air it keeps the leader's height. `constrain` still applies.

### 4.3 The rotation fix
Rotating looks wrong today for two reasons. Fix both:
1. **Camera.** The follow camera orbits a point `camera.shoulderOffset` (0.9 m) to the right of the leader, which is almost exactly where the partner stands. So you orbit the wrong character. F&J return `cameraShift()` with `centred: true`: the pivot is on the leader. Leading as J also lowers it by `jLift`, because he is short.
2. **Bodies.** The partner is glued to the leader's yaw. §4.2's own-pace catch-up replaces that.

`fnj.formation`: spacing 1.7 m · laneAngle 45° · fanTime 0.18 s · catchUp 20 m/s · leash 8 m · jLift −0.75 m

## 5. 1: swap
- On the press the other one becomes the leader **where they stand**. The motor teleports to the partner's feet with its velocity kept, takes the new body size and the partner's lane yaw, and the old leader becomes the partner on its own spot. No walking, no trade of places.
- The camera turns by `laneAngle` toward the new leader (right for J, left for F) over `turnTime` through `camera:lookTurn`, measured from where the camera looks now (`intents.cameraForward`), with the pitch unchanged. Mouse input keeps adding on top. The pivot glides across on the camera's normal follow smoothing.
- It works on the ground, in the air, while running and mid-combo. If the current stroke hasn't hit yet, the swap waits for contact. A partner's attack in progress plays on, and LMB held keeps the combo going from the new leader.
- If the new leader's capsule doesn't fit there (F under a low ceiling), undo it in the same tick and show "No room" for 0.6 s.
- A small nod from the new leader and a rim flash in their colour (F blue, J gold) say who you are.

`fnj.swap`: turnTime 0.22 s

## 6. Movement and look

Speeds stay at the shared defaults (run 8, sprint 13).

### 6.1 Idle and faces
- Both always **smile** (the user's call): F's small grin, and J's big open one with its corners up in his cheeks and his muzzle lifted by it. Only the Suit scowls, and J opens wide to swallow F (§12). *Deviation:* no `faces.ts` with other expressions.
- **All of J is one colour**: no cuffs, no dark wrists, no wooden bat. Everything he stretches is **rubber that widens smoothly** from his shoulder into the fist, foot, hand or ball at its end (`view/Sleeve.ts`), in the Suit and as blue J too. Only the **hammer** is a block on a thin handle.
- **How F holds a sword** (`view/Wield.ts`): low by his hip with the tip up, ahead and a little out; over his shoulder on the run; trailing behind in a crouch or slide; out wide in the air. Never bolt upright.
- **Crouching**, both squat on bent knees with their hands up in front of them, off the floor.
- F idles with the sword resting, bouncing lightly on his feet. J idles with a slow stretchy sway and an ear or belly wobble. They glance at each other now and then.

### 6.2 Sprint: a jolly run
Never the shared `sprint` pose (arms swept back) for these two. In `view/gait.ts`:
- **Leaning slightly back**, chest up, both **smiling**. Knees high, arms pumping loosely in front of them, elbows bent, a skip in every stride.
- A clear vertical bounce, twice per stride: root lift `bounce`, squash on contact, stretch at the top. F and J bounce half a stride apart, so they bob in turn.
- The hilts in F's backpack jostle. *Deviation:* J's ears and belly are part of his one solid body, so they don't lag; all of him squashes and stretches.
- The walk and run are the same idea, smaller.

### 6.3 Double jump: J's hand launches F
- **Look** (`view/HandLift.ts`): J's near hand swells up under F's feet. F squashes down onto it, J's arm gives under the weight, then heaves, and F shoots up at full stretch. The hand is left behind, and springs home.
- **Physics must match.** Set `air.airJumpVelocity` to 3, so the shared air jump is only a soft catch. `HandVault` listens for `movement:airJumped` and requests `fnj.vault` on the next tick:
  1. *Load* (`loadTime`): vertical velocity eases to `−sink`; horizontal velocity is kept.
  2. *Heave* (`heaveTime`): it ramps smoothly up to `launchSpeed`, plus `boost` along the wish direction.
  3. Leave through `transition('air', { launched: true })`.
- With J leading, the motion is the same. F leaves first, and J, who is you, is pulled up after him `followLag` later.

`fnj.vault`: loadTime 0.09 s · sink 1.5 m/s · heaveTime 0.11 s · launchSpeed 17 m/s · boost 3 m/s · followLag 0.06 s
`fnj.gait` (presentation): bounce 0.13 m · squash 0.07 · lean 11° back (the stride is `fnj.anim`'s)

## 7. LMB: the beat

### 7.1 One beat
A beat is one leader stroke. `combo/beat.ts` (pure) runs it in sim time; `Combo.ts` applies it.
1. **The leader's stroke:** windup → strike → contact → recovery, from the active table.
2. **The partner answers** half a beat later: its contact lands at `partnerDelay` × the beat's length after the leader's. At 0.5 the two alternate evenly at any attack speed. Hit, hit, hit, hit.
3. **Every `bigEvery` beats** the partner's answer is its **big attack** (§7.4) instead. With F leading it needs LMB **held** (`holdTime` 0.2 s): taps only ever get F's sword and J's ordinary answer, and the big attack waits, ready, for the next held beat.

- Tap for one beat; hold to loop. One press is buffered. The leader turns to the camera when a stroke starts.
- Movement isn't stopped. Strokes add a small lunge, and in the air they scale gravity down a little.
- The beat count survives a pause of `comboGap`, then resets. Swapping the pair resets it, so a new sword gets its full run-up. Swapping the leader keeps it.
- Being launched cancels the beat for both.

### 7.2 Who gets hit
- Every stroke hits **all** enemies in its arc and reach, measured from its own striker. Allies are spared and solids block.
- The leader's arc is centred on the camera's forward; the partner's on its lane.
- **The mark:** the last enemy the leader hit, for `markTime`. If the partner can reach the mark, it turns from its lane to strike it. Otherwise it takes the nearest enemy in its lane's arc, and with nobody there it strikes along the lane. So combos stay on one enemy, and the lane still catches others.

### 7.3 Keeping the combo together
- Ordinary strokes barely push (the `poke` hits in the tables), so the enemy stays in reach. Finishers, tipper hits and RMB moves launch.
- Even without swapping, the loop never dies. After a big attack the next stroke lunges up to `chaseLunge` toward the mark.

### 7.4 Big attacks and the sandwich
The partner's big attack is a **telegraph** (loud, readable), a **contact**, and a **set-up**: it *places* the enemy and stuns them briefly. Placement uses a `Reel` to an exact point, so it works at any percent. Each set-up suits the next pair in the rotation:

| Active pair | J's big attack | Leaves the enemy | Next pair |
|---|---|---|---|
| `grass` | flail throw that drags them back | 2 m in front of F, night sword range | `night` |
| `night` | grab, pull and hammer slam | 2 m in front of F, stunned | `demon` |
| `demon` | baseball swing | at the grass sword's tip | `grass` |

- **The sandwich:** hold LMB → big attack → 2 → the new sword's first stroke lands on the set-up enemy.
- **The swap cancels.** Pressing 2 any time from contact onward cuts the leader's recovery. It never interrupts J's big attack: he finishes it in the old shape, then morphs.
- **It always comes, and it has the stage.** On its beat it comes out whether or not anyone is there (the user's call): with nobody in reach he swings at the air or slams the ground, and whoever steps in before it lands is still hit. While it winds up F holds off, and for `swapPause` after it lands: that gap is the moment to press 2. A ring in the next sword's colour closes on F and tile 2 reads "Swap!". A 2 pressed during the wind-up is remembered and goes off as he lands it. No swap: F carries on.
- **Nothing spoils a set-up.** From the telegraph until the stun ends, the leader's strokes *with the same pair* only deal damage to that enemy (`damagePercent`: no launch, no extra stun), finishers and tippers included. The new pair's first stroke hits normally and ends the set-up. The same holds for F's big attacks when J leads.
- **The window is real.** Stuns are short enough that a late swap misses. The hammer stun fits an un-hasted demon stroke only if you swap within about 0.1 s of the slam. Haste (§9.2) buys about 0.2 s more.
- **Telegraph** (presentation only): J's big shape swells with a bright outline flash at the start, and a rising squash-and-stretch leads into contact.

`fnj.combo`: partnerDelay 0.5 [0.2–0.8] · comboGap 0.8 s · markTime 3 s · bigEveryGrass 5 · bigEveryNight 5 · bigEveryDemon 3 · lunge 0.8 m · chaseLunge 4.5 m · airGravity 0.45

## 8. 2: swapping swords (and shapes)
- **Time:** the next stroke may start `swapTime` after the press. With LMB held it starts by itself.
- **Before contact** the press is buffered until contact. During a roll it takes effect at the end.
- **The draw** (`view/Wield.ts`), 0.44 s, or 0.62 s for grass. He never waits for it: a stroke that comes sooner starts from wherever it has got to, with the new sword in his hand.
  - *night ↔ demon:* his right hand goes over his shoulder, drops the old sword in the backpack and pulls the new one out, over his head and down in front of him.
  - *grass → other:* the blade shrinks and **winds back round his right forearm** as that hand goes up for the other sword.
  - *other → grass:* the sword goes into the pack, his hands meet at his hip, and he **draws the grass blade out of his own forearm** like a scabbard, flinging both arms apart.
- **Carried look:** whichever of night and demon isn't in use shows its **hilt poking out of the top of the backpack** (`view/Pack.ts`), at crossed angles with its guard. Grass is bound to him: whenever it isn't in use, it is a band of vines round his forearm.
- J morphs with it: his hand squashes to a blob and pops into the new shape over `morphTime`.
- J leading: the same action, seen from J. F still does his animation.

`fnj.arsenal`: swapTime 0.16 s · morphTime 0.18 s

## 9. F leading: the three swords
**His whole body swings the sword** (`view/fBody.ts`). Every stroke is one of six cuts (forehand, backhand, overhead, rising, whirl, haul), each with its own windup, hit and follow-through for his hips, shoulders, both feet and his free arm. The hips and feet lead the blade and the free arm trails it: he measures the enemy with it, rips it back to his ribs, or throws it wide. His feet are planted where the cut needs them; on the run he leaps into each cut instead. One stroke starts from wherever the last left him.

Times are windup / strike / recovery in seconds, at normal speed. Damage in %, knockback `base+growth`. "poke" = base 1, growth 3, angle 15°.

### 9.1 Grass: long range
**LMB, a whip-sword.** The blade grows as it swings, lashes out to `reach`, **snaps** at full stretch, and springs back short. Four strokes: right diagonal, left diagonal, flat sweep, overhead lash.
- Each stroke 0.16 / 0.12 / 0.20, arc ±50°, damage 4, poke.
- **Tipper:** contact in the last `tipZone` metres deals `tipDamage` and launches (7+18, 30°), with a white crack, a leaf burst and a sharper hitstop.
- **The whip is the sword.** `LivingBlade` bends and stretches the grass sword's own blade (its model, cut into thin bands); the hilt stays in his hand. The tip trails the hand and catches up on the contact tick. It runs on past the nearest enemy to the farthest it cuts, or to a wall. The same blade wraps whoever he snares.

**J's assist in this pair is different: the spiky ball.** His whole hand is a morningstar on a stretched arm, whirling 360° around him for as long as LMB is held. With F leading this pair, it is his only attack: he never punches.
- It hits everything within `orbitRadius` every `orbitTick` (1.5 %, a tiny push). It covers the close range the whip can't.
- **Big: the flail.** The orbit tightens for 0.2 s, then the ball flies at the mark (or the nearest visible enemy within `flailRange`; he aims for you). It hits for 6 %, hooks them and drags them back to 2 m in front of F with a 0.5 s stun.

**RMB** (crosshair with `snareAssist` cone help, range `snareRange`):
- **Hold: snare.** The blade lashes out, wraps the enemy in a spiral, lifts them a little and **slams them to the floor**, grounded. They stay wrapped and pinned for as long as RMB is held, wherever F runs, jumps or rolls and whatever comes between; a miss tries again while it is held; releasing lets them go. LMB during a hold has J attack alone.
- **Tap: yank.** It wraps them and pulls them to 1.6 m in front of **J**, into the ball.
- A miss lashes and springs back in 0.35 s.

`fnj.grass`: reach 35 m · tipZone 6.5 m · damage 4 · tipDamage 8 · orbitRadius 2.4 m · orbitTick 0.3 s · orbitDamage 1.5 · flailRange 45 m · flailSpeed 110 m/s · flailDamage 6 · flailStun 0.5 s · snareRange 45 m · snareAssist 12° · slamDamage 8 · yankDamage 3 · yankSpeed 110 m/s · maxHold 0 s (0 = no limit)

### 9.2 Night: medium range, fast, cursed
**Look:** a dark, smoky violet aura licks along the blade, thicker with haste. The guard's eye glows and looks at the mark.

**LMB:** a fast, elaborate six-stroke combo, reach 3 m, arc ±60°. Every hit adds one **curse** stack.

| # | Stroke | Times | Damage | Knockback |
|---|---|---|---|---|
| 1 | rising diagonal | 0.08 / 0.06 / 0.10 | 2 | poke |
| 2 | backhand cut | 0.06 / 0.06 / 0.10 | 2 | poke |
| 3 | spinning flat slash (full body turn) | 0.09 / 0.08 / 0.12 | 2.5 | poke |
| 4 | reverse-grip rip up | 0.07 / 0.06 / 0.10 | 2 | poke |
| 5 | crossing X cut (two trails, one hit) | 0.08 / 0.07 / 0.12 | 3 | poke |
| 6 | leaping spin finisher | 0.13 / 0.09 / 0.22 | 5 | 8+24, 35° |

**Curse:** up to `curseMax` stacks for `curseTime`, refreshed by each hit. It ticks damage and raises all knockback the target takes (§3). The enemy wears a dark aura that thickens with the stacks (`view/CurseView.ts`, pooled, reads `effectsFor(id).curse`).

**J's assist:** alternating stretchy punches, 2.5 %, poke, reach 4.5 m.
**Big: grab and hammer.** One arm stretches out and wraps round the enemy (0.3 s), yanks them in front of F (0.12 s), and the other hand, a giant fist-hammer, slams down on them (0.16 s): 7 %, stun `hammerStun`, a floor crack.

**RMB: haste.** He holds the sword upright at his chest in **both hands**. A ghostly mist swirls up around him and sinks in, leaving a dark aura on him. For `hasteTime` his attack speed is × `hasteRate` **with any sword**. This is the reason to come back: buff on night, swap to demon, return when it runs out.
- The cast takes `hasteCast`. It can be cast moving or airborne, can be cancelled by a swap once it has taken effect, and can't be recast while active.
- J's answers speed up with the beat.

`fnj.night`: reach 3 m · curseMax 8 · curseTime 5 s · curseInterval 0.5 s · hasteCast 0.35 s · hasteTime 7 s · hasteRate 1.6 · hammerDamage 7 · hammerStun 0.85 s

### 9.3 Demon blood: the heavy hitter
**LMB:** three huge swings, reach 3.9 m, arc ±75°. He leans his whole body into each one, and the sword drags him round.

| # | Stroke | Times | Damage | Knockback |
|---|---|---|---|---|
| 1 | wide sweep, right to left | 0.42 / 0.14 / 0.36 | 11 | 3+8, 15° |
| 2 | backswing, left to right, a step in | 0.38 / 0.14 / 0.38 | 12 | 3+8, 15° |
| 3 | overhead crash that pops them up | 0.48 / 0.13 / 0.42 | 16 | 5+4, 75° |

Red slash trails with dripping sparks, a longer hitstop, camera shake.

**J's assist:** the beat is slow, so he throws **two** quick punches per beat to fill the gaps.
**Big: the bat.** His arms become one big baseball bat, all his own gold: only its shape says bat. He twirls it (0.25 s), lifts his front leg (0.15 s) and steps through a full swing (0.12 s) that meets the popped-up enemy: 8 %, a comic crack. The enemy flies straight to `tipZone / 2` inside the grass sword's reach along F's front and is stunned 0.7 s on arrival.

**RMB: Blood Cleave** (kept for now; §17). Hold to heave the sword overhead, up to `cleaveCharge`; release to split the ground. A line of red cracks runs `cleaveLength` ahead and pops enemies up. Damage and pop grow with the charge. It is slow on purpose, and haste shortens it.

`fnj.demon`: reach 3.9 m · batDamage 8 · batSpeed 90 m/s · batStun 0.7 s · cleaveMin 0.35 s · cleaveCharge 1 s · cleaveLength 6 m · cleaveDamage 14 (→ 24 charged) · cleavePop 14 m/s

## 10. J leading
F keeps the sword he last held and stands 45° to J's left. The same beat engine runs with the roles reversed.

**LMB: the flurry**, the same in every shape. Reach 4.5 m, arc ±60°.

| # | Stroke | Times | Damage | Knockback |
|---|---|---|---|---|
| 1 | stretch jab, left | 0.09 / 0.07 / 0.12 | 2.5 | poke |
| 2 | stretch jab, right | 0.09 / 0.07 / 0.12 | 2.5 | poke |
| 3 | giant open-hand slap | 0.13 / 0.09 / 0.16 | 3.5 | poke |
| 4 | long-leg roundhouse | 0.14 / 0.09 / 0.18 | 4 | poke |
| 5 | double-fist hammer from above | 0.18 / 0.10 / 0.26 | 6 | 7+20, 35° |

**F's answers** are strokes of his active sword, from §9's tables in order, **at that sword's own speed** (the user's call), not J's: the first lands at the partner delay if the sword is quick enough, then he swings back to back while J's flurry runs. Haste speeds both. Taking F back mid-swing waits for that swing to finish. Every `bigEveryJ` beats (4) he uses his RMB as his big attack. J holds off until it lands and for `swapPause` after (`popPause` for the demon pop). There is no ring or prompt as J (the user's call). F cuts his own recovery for it, and doesn't start a swing too slow to fit in first. RMB pressed early waits for it:

| Pair | F's big attack | Sets up J's RMB |
|---|---|---|
| `grass` | yanks the enemy to 1.6 m in front of J | the spinning ball, point-blank |
| `night` | casts haste (it speeds both); while it still runs he skips it and keeps swinging | F double-strikes while J grabs and hammers |
| `demon` | a quick cleave whose crack runs out to the enemy and pops them straight up in front of J, about 2 m, to fall into the swing | the bat, like a pitched ball |

**RMB: J's big attack, by hand.** Aimed with the crosshair. Played by hand these **launch**, where the partner versions place.
- **Spiky ball:** hold to spin it round him, growing to full size and speed over 0.6 s and hitting close enemies every 0.2 s (2 %). Release to throw it along the crosshair, up to 45 m (10 %, 8+22; half for a quick flick). It flies out, then springs back.
- **Grab and hammer:** he grabs the enemy under the crosshair (range `grabRange`, a little aim help), pulls them in front of both of them and hammers: 9 %, stun 1.2 s. A miss still slams the ground in front of him.
- **Baseball bat:** hold to keep twirling the bat, up to 1.2 s for ×1.4 power. Release for the leg kick and a **level swing all the way round him**, never an overhead slam: 13 %, 12+34, 32°, reach 3.4 m. The follow-through wraps round his body, and he shades his eyes to watch it go.

**Bat into grass.** Launching an enemy with the bat opens `chaseTime`. Pressing 2 in it (bat → ball, so F takes the grass sword) makes F **snare that enemy out of the air** by himself, at up to `chaseRange`, and **pull them in front of J**. With RMB held he slams them to the floor instead and pins them for as long as it is held; 1 takes F over without letting go. Nobody let go keeps the speed they were caught at.

**Hammer into demon.** The same after a hammer aimed by hand: pressing 2 (hammer → bat, so F takes the demon sword) within `chaseTime` has F cut that enemy with one full demon swing by himself, no LMB needed. Until then F's own answer only hurts them, so the stun holds.

F answers a ball or hammer aimed by hand with one swing, two when hasted, and fights on beside J while LMB is held. With **LMB and RMB both held** (the spinning ball, the twirling bat) every third thing he does is his big attack (`bigEveryHeld`), so he yanks people into the ball.

`flurry` section: grabRange 16 m · throwRange 45 m · batReach 3.4 m · popRange 30 m · chaseTime 1.2 s · chaseRange 60 m · popWind 0.14 s · popPause 0.45 s

## 11. 3 (F): Aww Yeah punch
A super-hero double punch, side by side: F's **right** fist and J's **left**, both straight ahead. The partner turns in from its lane, so the two are parallel.
They are **mirror images** (the user's call): the partner steps up level, both use one pose (`view/heroPose.ts`), and both fists stop at the same distance.
1. *Windup* 0.2 s: a quick **fist bump** with the arms they are about to punch with, then both coil.
2. *Strike* 0.06 s: J's arm stretches and his fist swells to giant size. F's **grass arm erupts**. Both lean into it.
3. *Hold the pose* 0.55 s: the lunge, with comic-book impact stars on both fists (`view/ComicFx.ts`) and a camera shake. This frame is the whole point.
4. *Celebration* 0.5 s: the arms snap back and both jump, fists to the sky, under a big **AWW YEAH!**

**The grass arm** (from the user's reference): it bursts from his right shoulder, far bigger than he is, as thick as his whole torso. It is a trunk of four or five bulging, twisted, overlapping segments in dark olive green, covered in short leaf-shaped thorns with darker curl lines, and it ends in a flared crown of thorns around a fist. It grows so violently that his body trails off it a little. Use a thick, thorned `Tendril` plus a fist mesh.

Hits everything in a box `length` × `width` ahead: 14 %, 22+52, 30°. The cooldown starts at the strike. It works in the air (they hang for the pose). Whatever sword he has stays in his left hand or pack.

*Deviation:* the arm is its own chain of solid segments (`view/GrassArm.ts`), not a `Tendril`: a tube can't bulge, twist or carry thorns.

`fnj.doublePunch`: length 8 m · width 3.2 m · damage 14 · cooldown 6 s

## 12. 4 (F): the Suit
F wears J as a huge muscle suit. **Fast but heavy**, a rampaging giant.

**Look** (from the user's reference): a towering golden-yellow bodybuilder. J's face is the hood: two big round white eyes with black backs bulging from the top corners, his muzzle and little black nose hanging like a visor over the opening, a floppy jowl each side. **F's pale face scowls out of the mouth**, brows down. No neck, enormous round shoulders and arms, slab pecs, a six-pack drawn with thin dark lines, thick thighs tapering to small feet. **He is J blown up, not a bodybuilder:** one wide barrel from the hood to the hips with no waist, and from behind, shoulder blades, a spine line and round **butt cheeks**. Its own rig (`suit/suitLook.ts`). Use the `scarf1–3` joints as left pec, right pec and belly, on springs, so the muscles **bounce**.

**Enter** (about 1.7 s, held still, on the ground, needs room; it retries and says "No room" as George's dinosaur does):
1. J turns to face F, **leans right back** and opens his mouth enormously wide.
2. F takes two steps and **dolphin-dives** into it, arms first, feet last.
3. J gulps, bulges and inflates into the suit.
4. **The flex:** a sprinter's victory pose, one arm drawn back like an archer and the other pointing to the sky, then a snap into the double biceps. The pecs and arms bounce on each beat.

**Idle:** a front double-biceps pose, breathing, now and then bouncing the pecs one at a time.

**Movement:** a temporary profile: run 10, sprint 23, strong acceleration, high gravity, no air jump, no rolls. The sprint is a real sprinter's run (upright drive, pumping arms, high knees), never arms swept back. Footfalls kick up dust and shake the camera a little.

**Attacks**
- **LMB: big left punch. RMB: big right punch.** One per press, **as fast as they are clicked** (the user's call), with either hand; holding doesn't repeat. Times 0.02 / 0.03 / 0.28, and the next click cuts the recovery. Reach 3.2 m, ±60°, 4 %, 5+18, 25°, a 2 m lunge. Punching doesn't slow a sprint.
- **LMB + RMB held: thunderclap.** With both held for 0.18 s he spreads his arms, trembling, while air is sucked in. Releasing either button claps: a shock ring that grows with the charge. Moves at 35 % speed while charging. In the air he sinks slowly while charging, and the clap **throws him back**, hands and feet trailing out in front.
- **Space:** a tap jumps. **Holding** it carries the same jump on much higher (never a second kick: he has one jump), hangs for a moment, rolls onto his side and comes down **elbow first**, the other fist on his waist (El Primo), on the ground point under the crosshair (at most `dropRange` away). The slam hits in a radius and grows with the fall.
- **LMB or RMB in the air: ground punch.** He drops at once onto the ring that marks his landing point, fist first, into a superhero kneel. It works from a plain jump or the leap, and hits less hard than the elbow. Both buttons within 0.05 s are a clap instead.

**Exit:** `suitTime` runs out, or 4 again. The suit pops like a balloon, F tumbles out in front and J lands in his slot. 1, 2 and 3 are off meanwhile.

*Deviations:* he keeps the shared slide (on the seat of his pants, still flexing). Footfalls shake the view through a small shared event, `camera:shake`. A launch before F is swallowed calls the change off with no cooldown. A held Space jumps first and becomes the leap after `leapHold`, so a tap has no delay. The slam's radius grows with the fall too (5 → 9 m). The two presses that begin a clap on the ground still throw their punches, since a punch can't wait. From low down the ring stays closer (`dropSlope`). When time runs out mid-move, he finishes the move before he pops; 4 pops him at once.

`fnj.suit`: height 2.9 m · radius 0.75 m · runSpeed 10 m/s · sprintSpeed 23 m/s · jumpVelocity 17 m/s · gravity 40 m/s² · punchDamage 4 · clapMin 0.25 s · clapCharge 1.6 s · clapRadius 5 m (→ 14) · clapDamage 8 (→ 22) · clapBase 10 m/s (→ 22) · clapGrowth 20 m/s (→ 40) · leapGravity 29 m/s² · dropSpeed 44 m/s · dropRange 18 m · dropRadius 5 m (→ 9) · dropDamage 16 (→ 28 from 15 m up) · fistRadius 3.5 m · fistDamage 10 · clapRecoil 13 m/s · suitTime 20 s · cooldown 12 s · cameraScale 1.35

## 13. 3 (J): launch F
The riskiest move: build it in the order of the roadmap's two tasks. **One object owns the flight.** `launchPath.ts` (pure) holds the origin, direction, phase and distance flown, and both bodies are *read from it*: F at `s`, J at `s − followGap`. Neither is simulated separately, so they can't drift apart and swapping leaders mid-flight is safe.

1. **Load** (`loadTime`, on the ground; 3 held in the air waits for the floor): J shoots up to ×`growth`, a giant about 8 m tall, and stands **side-on**, upright and still, hands on his hips, looking at the target. His rear reaches out like a pair of hands, two long, round cheeks (the user's reference), takes F by the legs, carries him round behind J and hoists him out to J's right, so that **F is in the middle of the view**, under the crosshair. F is one line with his sword.
2. **Aim:** the crosshair aims, from high over J's right shoulder (`aimPull`, `aimLift`, `aimSide`), so shots go down at far targets. J holds still (no bobbing) and shuffles slowly. 3 again or RMB lets F down (no cooldown); so does `aimTime` running out.
3. **Launch** (LMB): J winds up and **slings F round with his hips** (`swingTime`, `launch/swing.ts`), letting go ahead of him and higher up, about 7 m over the floor. LMB pressed while loading goes off as soon as he is ready. F flies dead straight, **body and sword one line**, head first, spinning slowly with a coloured streak from the active sword. Enemies on the way are hit once each and don't stop him.
4. **Follow:** J shrinks back to normal in 0.15 s, springs up after him (`catchUp`), and flies directly behind him on the same line. The motor (the leader) runs `fnj.launch`, a displacement state that moves to its place on the path.
5. **It ends** one of two ways:
   - *His sword's tip hits the world:* an impact slam, and he is stuck there quivering like an arrow for `stickTime`. J arrives behind him. Then he **pulls himself out**: two tugs, it gives, and he springs up and swings round onto his feet in his place, never snapping back.
   - *Aimed up on purpose* (steeper than `parasolAngle`), after `flyTime`: the path turns ballistic, with `coast` of his speed. As soon as he falls, J becomes a **parasol**: a round, scalloped golden canopy with his face on it, his arms the straps, holding F by the back. They drift down slowly with WASD steering until they land, or Ctrl lets go early; either way J folds back down to F's side. The face looks back at the camera, where the player sees it.
   - *Aimed lower than that* he never gets a parasol: downward he goes dead straight to the floor however far it is, and level with nothing ahead he noses over after `flyTime` and still lands as an arrow.

**Swapping (1)** works during the flight and the drift: the motor moves to the other place on the path. Diving, it is only a point of view, and LMB, RMB, 2, 3 and 4 do nothing. Drifting with F leading, LMB gives F's sword strokes alone (J is busy being a parachute); with J leading, LMB does nothing.

**Safety rules**
- F's path is swept with a sphere against the world, so it always ends in free space. J is on the part already flown.
- If the leader's capsule can't reach its place for 0.2 s, end the flight and re-form where the leader is.
- A launch by an enemy, a respawn, a fighter switch or falling out of the world ends every phase cleanly: sizes, poses, parasol and formation all restored. Test each one from each phase.

`fnj.launch`: loadTime 0.45 s · growth 6 (J's capsule stays small) · aimTime 5 s · aimSpeed 3 m/s · aimPull 1.8 · aimLift 2 m · aimSide 1.6 m · swingTime 0.28 s · flySpeed 46 m/s · flyTime 1.2 s · parasolAngle 15° · catchUp 1.8 · followGap 2.6 m · pierceDamage 12 · impactDamage 16 · impactRadius 3.5 m · stickTime 0.6 s · coast 0.35 · fallSpeed 4.5 m/s · driftSpeed 8 m/s · cooldown 8 s

## 14. 4 (J): Blue Form
J leaves F and goes wild in the air.

**Look** (the user's reference: the second of their three blue Jakes, traced from it; `blue/body.ts`): `size` times as big, bright mid-blue with a thin ink outline, cut in chunky flat facets with squared-off sides. **One upright gumdrop**, about 1.8 times as tall as wide, his head overlapping his body with no neck; never flat, segmented or dragon-like. **Five big cream petal eyes**, black down one side, fan from a small dog's muzzle to his crown; slim arms and legs, a big ice spike on the crown and three down the back, and **small, pale, boned bat wings** low on his back that never touch his head. He hovers slouched with his arms hanging, and at speed he flies nearly flat, one arm ahead, the other and his legs trailing. He stands on the capsule's feet and is drawn bigger than it (`flyHeight`).

**F on his own:** he stays exactly where he was (if airborne, he drops to the ground first), in a guard stance, and fights by himself: whenever an enemy is in reach of his active sword he turns to the nearest and runs his LMB strokes. No big attacks. He can't be hurt.

**J's controls**
- **WASD fly** (camera-relative), **Space up, Ctrl down, Shift faster.** Quick response. He is drawn exactly on his path: one slow wave down his body and a bank into turns, with no wriggle, darts or corkscrews (the user read those as jitter).
- **RMB hold: five arms.** Up to five arms burst out of his body, each grabbing the nearest visible enemy within `armRange` by itself, and pull them in to points around him. They are carried along while it is held, up to `armHold` from the first catch; then they are dropped, from rest. Free arms keep reaching while it is held; no cooldown (`armCooldown` 0), so he can let go and grab again at once for whoever is nearest now. Launched, it takes a new press.
- **LMB hold: flurry.** A big hit every `flurryTick` from a fixed list of eight limbs and angles (fists, tail whip, bite, wing slap, foot, headbutt, whirl), striking everything within `flurryRadius`, the grabbed ones included. **Each hit is a part of J swelling up huge**: a fist or foot as big as he is on a stretched limb, his head (all teeth for the bite), his tail into a club, his wings, and for the last all of him with both fists out. It turns his whole body, with a big crescent through the air and a comic star on whoever it hits. With nobody near they fan out where the camera sees them. Every eighth hit launches whoever isn't held, and he rests `finishRest` so they fly clear.
- 1, 2 and 3 are off.

**End:** the time runs out, or 4 again. He drops anyone he holds and **streaks straight back to F** (`returnSpeed`), then folds back into gold J in his slot beside him, still leading. If something blocks the way for 1.5 s he teleports there.

`fnj.blue`: size 2.3 · flySpeed 17 m/s · fastSpeed 25 m/s · response 8 1/s · flyHeight 2.4 m · blueTime 20 s · armCount 5 · armRange 16 m · pullSpeed 30 m/s · armHold 3 s · armCooldown 0 s · flurryTick 0.18 s · flurryRadius 6 m · flurryDamage 2.7 · eighth hit: base 16 m/s, growth 22 m/s, angle 40°, finishRest 0.45 s · cameraScale 2.1 · returnSpeed 42 m/s · cooldown 14 s

## 15. Action rules (`actionRules.ts`)
| Entry | Blocks | Runs |
|---|---|---|
| `combo` | — | a beat. 2 cuts its recovery; 1 and 2 wait for contact |
| `swap` | — | the camera turn |
| `heavy` | `special`, `forms` | an RMB move, press to recovery. Cancels `combo` |
| `special` | `*` | Aww Yeah punch, or loading, flying and drifting (§13's own swap rule applies) |
| `forms` | `*` | entering, wearing and leaving the Suit or Blue Form |
- Holding the snare is the exception to `heavy`: LMB may run J's side of the beat.
- Being launched cancels everything, drops anyone held and breaks a loaded launch. The Suit and Blue Form themselves last through it.

## 16. HUD (`hud.ts`, `icons.ts`)
- **Theme:** F's blue and J's gold. The accent follows the leader through `hudTheme()`, which rebuilds nothing, because 1 is pressed mid-combo. `hudForm()` is `null`, `'j'`, `'suit'` or `'blue'`; the last two have their own colours and portrait.
- **LMB** names the swing (F: Whip / Slash / Hack; J: Punch), and its progress bar is the **beat count toward the big attack**. While J aims his shape by hand it names F's swing, since LMB is F's then; while F has someone pinned it reads Pummel, since it is J's.
- **RMB** names the move: Snare / Haste / Cleave, or Ball / Hammer / Bat. Held, it says what letting go does: Release, Throw, Swing. Haste drains its bar.
- **1** "Be J" or "Be F". **2** the active pair, with the next one as `sub`. **3** "Aww Yeah" or "Launch F" (then LMB "Fire!" and RMB or 3 "Cancel"). **4** "Suit" or "Blue", then "Split up" or "Go home" with the time left.
- **2 flashes** (`AbilityStatus.urgent`) in the next weapon's colour when it is time to press it: "Swap!" in the set-up window, "Catch!" after J's bat hits and "Cut!" after his hammer does.
- In the Suit: LMB "Left", RMB "Right", both "Clap" with its charge; Space hints "Hold: elbow drop". In Blue Form: LMB "Flurry", RMB "Arms".
- Slots that can't act read "—". **Tags:** HASTE, SUIT, BLUE, LAUNCH.

## 17. Settled and provisional choices
**Settled by the user (2026-12-26). Don't reopen these:**
- J stands to F's right and F to J's left, each angled 45° outward. A swap is only the camera, so it feels like two real characters.
- The 45° angle closes while running and opens again when they stop or attack (§4.2).
- No automatic circling (§2).
- In the grass pair with F leading, J attacks **only** with the spiky ball: the orbit and the flail, never punches (§9.1).
- Blood Cleave is the demon sword's RMB for now (§9.3). The user plans to add something to it later, so keep `Cleave.ts` self-contained.

**Provisional:**
1. Partner big attacks place the enemy; the same moves by hand launch them (§10).
2. `bigEvery` is 3 for the demon sword and 5 for the others.
3. Haste can't be recast while it runs, and has no other cooldown.
4. The snare has no time limit.
5. Time limits and cooldowns for the Suit, Blue Form and Launch F.
6. F can't be hurt while J is blue.
7. Blue Form keeps the current blue model's face, with wings, spikes and a tail added.

## 18. Tests
Sim tests sit beside each part (`*.sim.test.ts`), pure math in `*.test.ts`.
- **Formation:** the slot is symmetric (swapping twice, or once, moves neither body by more than 1 cm); lane yaws are ±45°; the partner never passes through a wall; it catches up after a quick turn without exceeding `catchUp`; `attachPoint` is published every tick.
- **Swap:** velocity is kept; the camera turn has the right sign both ways; no room undoes it completely; it waits for contact.
- **Vault:** the apex is higher than a plain air jump; vertical speed dips before it rises; a coyote jump doesn't trigger it.
- **Beat:** contacts alternate at `partnerDelay` at every attack speed; the big attack comes on beat `bigEvery`; the count resets on a pair swap and after `comboGap`; one buffered press.
- **Targeting:** the mark is preferred; the lane still catches a second enemy; allies and cover.
- **Sandwich, for each pair:** with LMB held and 2 pressed on the big attack's contact, the next sword's first stroke lands while the target's `hitstun` is still running. Pressed 0.3 s after a hammer slam, a hasted demon stroke still makes it and an un-hasted one doesn't. (A dummy stands still, so test the stun, not the hit.) Same-pair strokes during a set-up add percent but never move the target or change its stun.
- **Curse:** stacks cap, refresh and expire; tick damage; the knockback multiplier; no effect on `fixedLaunch` hits; other fighters' hits unchanged on an uncursed target.
- **Grass:** tipper only in `tipZone`; hold pins until release; tap lands them in front of J.
- **Suit:** alternating is faster than repeating a hand; both held never also punches; clap scales; room check; the body and profile are restored after exit, launch and respawn.
- **Launch F:** F and J stay `followGap` apart on the path; swapping mid-flight changes neither position; every phase × every interruption restores everything.
- **Blue Form:** at most five are held; F strikes on his own and doesn't move; the return ends in formation, also when blocked.
- **Presentation:** the sprint pose keeps both hands in front of the hips' backward line at some point of every stride (never swept back); the unused swords' hilts are visible; the coil shows exactly when grass is stowed.
