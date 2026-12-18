# George Pig kit

Character 03: a small, chaotic mud-and-recoil fighter who bounces instead of running, and can eat his toy dinosaur to become one. He runs on the same motor, input, camera, combat, HUD and panel as Spidass and J Christ (`architecture.md` §4, `movement-system.md`, `combat.md`, `gui.md`; the action gate, movement profiles and props are in `characters/j-christ.md` §2–3 and §5).
- Everything here lives in `fighters/george/`, except the shared extensions in §2.
- Spidass's and J Christ's code, tuning and behaviour don't change.
- Each section ends with its tuning section: `key default`, with a range in brackets when it isn't 0 to about 3× the default. Every section is fighter-scoped (`george.<id>`), saved apart from the other fighters.
- *(provisional)* marks a recommendation for testing, not settled design. §19 lists them all.

**Identity.** Flair text: **SMALL PIG. MASSIVE PROBLEMS.** Tier: **Alpha** *(provisional)*; Dinosaur Mode approaches Unfair while it lasts.
- A toddler pig played as slapstick chaos: belly-slap jumps, mud, oinks that launch him, crying fountains, fart-jet tackles, cookie meteors and a dinosaur transformation.
- An original parody design. Don't reproduce the TV show's flat side-profile art, model sheets, logo, voice clips, music or catchphrases. The toy is "his toy dinosaur" and has no name.
- Fart humour stays small: tiny puffs and jets, never gross-out detail.

**Feel, next to the others.** An ordinary walk, then the fastest ground gait after Spidass's swinging: holding Shift turns the walk into continuous bunny hops. His slides and rolls are snappy. His air mobility comes from aimed recoil (Big Oink) and the fart dash, not from extra jumps.

## 1. Definition and input map
**Normal form**
| Input | Context | Move | Module (slot) |
|---|---|---|---|
| WASD | | walk | core `ground` |
| Shift held, moving | grounded | bunny-hop run (§4.2) | `BunnyHopAbility` (passive), state `george.hop` |
| Shift tap | | roll / air roll | core |
| Ctrl | | belly slide | core `slide` |
| Space, Space again in the air | | belly-slap jump, one air jump (§4.3) | core, George presentation |
| LMB press or hold | | throw mud, keep throwing (§5) | `MudAbility` (primary) |
| LMB while hopping | hop gait | mud-hop: throw → hop → splash (§6) | `MudAbility` + `george.hop` |
| RMB | | Big Oink: cone shove and recoil (§7) | `OinkAbility` (secondary) |
| 1 | | Cry (§8) | `CryAbility` (d1) |
| 2 | | Backflip Dash (§9) | `DashAbility` (d2) |
| 3 | | Cookie Meteor (§10) | `MeteorAbility` (d3) |
| 4 (a held key waits) | grounded | Dinosaur Mode (§11) | `DinoModeAbility` (d4) |

**Dinosaur form** (same keys)
| Input | Move | Module |
|---|---|---|
| LMB | chomp → tail swing → reverse tail swing → chomp … (§11.4) | `DinoModeAbility` claims primary |
| RMB hold | sustained roar (§11.5) | `DinoModeAbility` claims secondary |
| 1, 2, 3 | enhanced Cry, Dash, Meteor (§11.6) | the same modules, scaled |
| 4 again | end early *(provisional)* | `DinoModeAbility` |
| Shift hold | heavy stomp-run (core sprint, no hops) | core |

```ts
export const george: FighterDefinition = {
  id: 'george',
  displayName: 'George Pig',
  ui: { accent: '#3f8efc', accent2: '#ffd23f', portrait: { height: 1.35, distance: 1.3 }, decor: GEORGE_DECOR },
  forms: { dino: { ui: GEORGE_DINO_UI, createPortraitSubject: createDinoPortrait } },   // §2, §15 (T60)
  body: { radius: 0.42, standingHeight: 1.45, lowHeight: 0.85, tetherOrigin: 0.95 },
  capabilities: { sprint: true, slide: true, roll: true, airRoll: true },
  tuning: { /* §4.6 */ },
  actions: { rules: GEORGE_RULES, busy: ['roll', 'airRoll', 'george.transform'] },   // §12
  abilities: {   // order matters: the dinosaur claims LMB and RMB before Mud and Oink see them
    d4: () => new DinoModeAbility(),
    d2: () => new DashAbility(),
    d1: () => new CryAbility(),
    d3: () => new MeteorAbility(),
    primary: () => new MudAbility(),
    secondary: () => new OinkAbility(),
  },
  passives: [() => new GeorgeBody(), () => new GroundPatchesAbility(), () => new BunnyHopAbility()],
  createPortraitSubject: (height) => createPortraitSubject(georgeParts(), GEORGE_COLORS.yellow, height),
  createPresenter: (ctx) => new GeorgePresenter(ctx),
};
```
- **Registry:** one line in `fighters/registry.ts`.
- **Ids.** Modules: `george.body`, `george.patches`, `george.hop`, `george.mud`, `george.oink`, `george.cry`, `george.dash`, `george.meteor`, `george.dino`. Movement states: `george.hop`, `george.dash`, `george.transform`. Poses are namespaced the same way.
- Modules reach each other with `ctx.module(id)` at use time, never at init (passives are created after the slotted modules).

## 2. Fit with the existing systems
**Reused as is**
| System | George uses it for |
|---|---|
| Motor, core states, `locomote`, `states/common.ts` helpers | walk, jumps, slide, rolls; the hop state calls the same helpers |
| `overlayTuning` + `MotorApi.useTuning` | his two profiles, pig and dino, both carrying the water boost (§3) |
| `ActionGate` + `FighterDefinition.actions` | the rules in §12 |
| `ButtonClaims` | the dinosaur takes LMB and RMB, as Spidass's web line takes LMB |
| `AbilityContext.module` | reading the form, the patch store and the hop state at use time |
| `Projectiles`: a tinted ball, `look: 'hidden'`, `onImpact` | the mud ball; the cookie meteor |
| `CombatWorld.forEachInRadius`, `findInCone`, `sweep`, `dealHit`; `blastDamage` | splash, oink cone, meteor target and blast, dash contact, chomp and tail |
| `Prop` + sockets | shovel (`handR`), bucket (`handL`), toy dinosaur (`back`) |
| `ProceduralRig`, `ActionLayer`, namespaced poses | both forms |
| `AbilityStatus` icon, tint, timer, hold; `Fighter.jumpPips()` | the HUD (§15). The pips show by themselves in dino form, which has no air jump |
| `combat:explosion` (`ExplosionFlash`), `vfx/Shockwave` | the meteor flash; the oink and roar onset rings |
| Fighter picker, character select, Tab wheel | selecting him |

**Shared extensions.** Each is the smallest change that works, and Spidass and J Christ play exactly as before. The task column says when each is built, so nothing lands before it's needed.
| Extension | Where | Why | Task |
|---|---|---|---|
| `AirState.enter` payload gains `launched?: boolean` (no coyote, no jump cut) and `coyote?: boolean` (arms coyote whatever the previous state) | `movement/states/AirState.ts` | Today, entering `air` from `ground` without `jumped` arms coyote (a free jump after a recoil), and `jumped` arms the jump cut (releasing Space would cut a recoil's rise). Coyote is also armed only from `ground` and `slide`, so running off a ledge from `george.hop` would get none. | T48 |
| `fighters/Cooldown.ts` | a promoted copy | A third fighter needs the same sim cooldown. Spidass and J Christ keep their own copies until a later cleanup. | T48 |
| `world/SurfacePatches.ts` | new, pure sim, tested | The puddle and water-patch store (§13). Kind-agnostic, with no fighter imports, pooled. Two kinds already need the same lifecycle and queries. | T48 |
| `CharacterBody.fits(dims)` and `resize(dims)`; `MotorApi.body`, `canResizeBody(dims)`, `resizeBody(dims \| null): boolean` | `physics/CharacterBody.ts`, `movement/` | Dino Mode needs a bigger capsule. A resize tests the new standing capsule where he stands and refuses if it doesn't fit. Null returns to the definition's body; `motor.reset` does the same as a backstop. | T57 |
| The aim origin and camera follow the current body | `createFighter.ts`, `core/Game.ts`, `camera/ThirdPersonCamera.ts` | Aim origin = `tetherOrigin × body.standingHeight / def.body.standingHeight` (exactly the old value for a fighter that never resizes). The camera's `height()` reads `fighter.motor.body`. A new `FollowContext.scale()` multiplies the pivot heights and distances, damped. | T57 |
| `AbilityModule.cameraScale?(): number \| null` → `Fighter.cameraScale()` | `fighters/types.ts`, `createFighter.ts` | The dinosaur pulls the camera back. The first non-null wins; the default is 1. | T57 |
| `AbilityModule.slotStatus?(slot)` | `fighters/types.ts`, `createFighter.ts` | While transformed, the dinosaur module reports LMB's and RMB's whole status (label, icon, cooldown). It generalises `slotLabel` and is checked first. | T57 |
| `Combatant.push(dv)` | `combat/types.ts`, `TrainingDummy` | A sustained wind (the roar) that isn't a hit: it adds velocity only, with no damage, hitstun, hitstop or event. It clears a reel, and leaves the ground only when `dv.y > 0`. | T58 |
| `ProceduralRig` takes an optional skeleton override | `presentation/ProceduralRig.ts` | The dinosaur's rest pose: the `scarf1–3` chain becomes a tail from the hips, the legs shorter and thicker, the head bigger. Joint names don't change, so poses and sockets still work. | T59 |
| `FighterDefinition.forms?`, `AbilityModule.form?()`, `Fighter.form()`, `Fighter.ui` | `fighters/types.ts`, `createFighter.ts`, `core/Game.ts` | Dino Mode's HUD theme and portrait. `Game` pre-renders each form's portrait and rebuilds the `GameHud` when `fighter.form()` changes, as a fighter switch already does. `ui/` is untouched. | T60 |

Not built: a hurtbox that follows the hop arc or the dinosaur's size (players can't be hit yet), and a dinosaur step height (§19).

**Risks**
| Risk | Mitigation |
|---|---|
| The 4 m dinosaur doesn't fit under overhangs and doorways | the fit test refuses the transformation, and the tile says "No room"; a failed resize during the growth cancels with no cooldown |
| The camera at 2× distance clips into buildings | the camera's sphere cast already pulls it in; the scale is damped |
| Rebuilding the HUD on a form change restarts card animations | it happens twice per transformation, behind a burst; if it looks bad, swap CSS variables instead (a `ui/` change, deferred) |
| Mud-hop timing depends on hop rate, lead and flight time together | the relationships are formulas (§6), the defaults are checked by a sim test, and F3 draws the predicted landing |
| Oink chains turning into flight | three charges, a per-airtime decay, a recovery window |
| George's profile is lost on respawn (`motor.reset` swaps to the base set) | `GeorgeBody` re-installs the wanted profile each tick when `motor.tuning` differs: one tick without the boost at respawn |
| Many tunables | grouped into collapsible sections; the movement-related ones reuse the shared movement sections |

**Docs and code that differ** (found while planning; none blocks George):
- `architecture.md` §3 says the registry holds `{ spidass }`; it holds `{ spidass, jchrist }`. It names Spidass folders `concussiveBlast/` and `spiderDrone/`; they're `concussive/` and `drone/`, and `webTether/` isn't listed.
- `architecture.md` §4's contracts lack `AbilityModule.visual`, `hudLine`, `slotLabel`, `AbilityContext.movement` and `vfx`, and `MotorApi.face()`. §6's `ability:used` lacks `duration`.
- `movement-system.md` §12's Spidass column predates the bakes (sprintSpeed 16 there, 28.2 in `definition.ts`). Expected: the doc says the definition is authoritative.
- `characters/j-christ.md` §10 doesn't list `surfEndlessJumps`, which `surfSet.ts` reads.
- `characters/j-christ.md` §7 describes one flask with a refill and a `flaskOut` gate entry; the code throws several flasks at once, with `refillTime` as a cooldown (as CLAUDE.md's controls say). §3's table also lists `flaskOut` and `bookOut` blocking Breakdance; in `actionRules.ts`, `flaskOut` is absent and `bookOut` blocks nothing.
- J Christ's surf mount hop enters `air` from `ground` with no payload, so coyote is briefly armed. The `launched` payload above is the fix; J Christ isn't changed here.
- `cooldown.ts` and `aiming.ts` are duplicated in both fighter folders; George is the third user (hence `fighters/Cooldown.ts`).
- Every module reads `ctx.def.body` for origins. That's right for fixed-size fighters; George's modules use the form-aware helpers in §3 instead.
- There's no master GDD and no tier classification in the repo. `docs/characters/README.md` starts the roster.
- Phase 4's T47 (J Christ feel gate) and phase 1's T15–T16 are still open.

## 3. Forms, body and profiles
**`GeorgeBody`** (`george.body`, passive) owns what George's body and movement profile are right now:
- `form: 'pig' | 'dino'` and `setForm(form): boolean` (T57): resizes the capsule and swaps the profile; false if the dinosaur doesn't fit.
- `scale`: `motor.body.standingHeight / def.body.standingHeight` (1 as a pig).
- `chestHeight()`, `handPoint(hand, out)`: origins scaled by `scale`. George's modules never read `ctx.def.body` for origins: that's the pig's.
- `waterBoost` (written by `george.patches`, §13) and `actionScale` (written by the dinosaur's attacks, §11); both 1 by default.
- Its `fixedUpdate` re-installs the wanted profile whenever `motor.tuning` isn't it.

**Bodies** (capsules, feet at the origin)
| | radius | standing | low | chest |
|---|---|---|---|---|
| pig | 0.42 | 1.45 | 0.85 | 0.95 |
| dino | pig × `dinoScale` | pig × `dinoScale` | pig × `dinoScale` | pig × `dinoScale` |

At the default `dinoScale` 2.8: radius 1.18 m, standing 4.06 m, low 2.38 m.

**Profiles.** George never plays on his bare base set. Two overlays are built once in `GeorgeBody.init`:
- `pigSet = overlayTuning(base, { ground: { runSpeed: () => base.ground.runSpeed × speedFactor(), sprintSpeed: () => base.ground.sprintSpeed × speedFactor() } })`
- `dinoSet = overlayTuning(base, { ground, air, slide, roll })` with the dinosaur's values (§11.3), its speeds also × `speedFactor()`.
- `speedFactor() = waterBoost × actionScale`, plain numbers read live. Nothing is allocated per tick.
- `AbilityContext.movement` stays the base set.

Before T54 the factor is always 1; before T57 only `pigSet` exists.

## 4. Movement
### 4.1 Walk
The core ground state at his `runSpeed` (6.5 m/s; the panel calls it Run speed, and for George it's his walk). A waddle: short steps, the belly bobbing, the bucket swinging. Never hops.

### 4.2 Bunny-hop run (`george.hop`)
**Model: a grounded gait with a sim hop clock.** The capsule stays on the ground, with snap, autostep and slopes as for `ground`. A sim clock divides travel into hops, and the presenter draws each hop's arc. Landings are sim events at sim positions, which is what the mud-hop needs.
- *Why not physical hops:* real arcs would leave the ground three times a second, fighting the ground probe, snap, coyote and autostep. They'd bob the camera and make curbs and slopes unreliable. A grounded gait keeps every shared rule intact, and keeps the jump resources separate by construction.
- *Consequence:* the hurtbox doesn't rise with the arc. Players can't be hit yet; when they can, a hurtbox can read the hop phase from the snapshot.

**Entry.** `BunnyHopAbility` (passive, pig form only) requests `george.hop` when the motor is in `ground`, grounded, `sprintConfirmed` (Shift held past the tap threshold, so a dodge tap never starts a hop) and `wishMag > 0`. Until confirmation the ground state already accelerates toward `sprintSpeed`, so speed is continuous.

**State** (`snapToGround: true`, `project`, profile `standing`):
- **Horizontal:** `locomote` with maxSpeed = `ground.sprintSpeed` (through the active profile, so the water boost applies), accel = speed < runSpeed ? groundAccel : sprintAccel, noInputDecel = reverseDecel = groundDecel, turnGrip = `hopTurnGrip`, overspeedFriction = `hopFriction` (low, so slide and oink momentum carries through hops), reverseAngle = the ground's. Facing turns toward wishDir at `rotationSpeed`. v.y = 0.
- **Clock:** `phase` runs from 0 to 1 over the current hop's duration (nominally `1 / hopRate`). At 1 he lands: emit `ability:used { ability: 'george.hop', variant: 'land', x, y, z }`, count the hop, and take off again on the same tick at phase 0. `progress()` returns the phase.
- Only the mud-hop (§6) changes a hop's duration or adds steering.
- **Transitions**, all through `common.ts`:
  - `tryGroundJump`: a normal ground jump (`kind: 'ground'`);
  - `tryRoll`, `trySlide`;
  - Shift released or no input → `ground` at once (the presenter lands the arc quickly);
  - postMove, not grounded → `leaveGround` with the `coyote` payload, so running off a ledge keeps coyote time.
- **Jump resources:** hops never read or write `airJumpsLeft` or `airRollsLeft`. The state is grounded, so Space is always the ground jump, and the air jump is still there afterwards.
- **Pose** `george.hop`: arc height `hopHeight × 4p(1 − p)`, a squash at contact and a stretch at takeoff, feet together, ears flapping.

Reference: at sprintSpeed 22 m/s and 3.2 Hz, a hop takes 0.31 s and covers 6.9 m.

`george.hop`: hopRate 3.2 Hz [1–8] · hopHeight 0.45 m [0–1.5] (presentation) · hopTurnGrip 85 m/s² [10–300] · hopFriction 0.6 1/s [0–10]

### 4.3 Jump and double jump
- **Sim:** the core ground and air jumps, unchanged. `maxAirJumps` 1: one ground jump plus one air jump.
- **Presentation**, on `movement:jumped` (every kind except `zip` and `wall`) and `movement:airJumped`:
  - the `bellySlap` action (0.18 s): hands come to the belly, slap (the belly squashes), arms fling up;
  - a tiny fart puff at his hips, behind him, in world space: a pooled ring of small pale green-grey spheres that swells and fades. An effect only.
  - No flips: his presenter maps `doubleJump` to his jump pose and plays the slap instead.
  - Jumping out of a hop, the arc offset blends to 0 over 0.1 s as the real jump rises.

`george.puff` (presentation): puffSize 0.5 m · puffDuration 0.45 s · puffCount 8 [3–16]

### 4.4 Slide and slide jump
- The core slide, with a strong entry boost, low friction and high steering (§4.6). Shown as a head-first belly slide, arms forward.
- Slide jump: core (`slideJumpVelocity`, `slideJumpBoost`), with the belly slap and puff.
- Landing with Ctrl held and speed slides again (`slideOnLand`), so slide → jump → slide chains.

### 4.5 Roll and air roll
Core states. The roll is a short, very fast tuck: he's nearly a ball. The air roll is a quick curl with a small dive.

### 4.6 Movement profile
Definition overrides through the shared sections (in the panel: George's General movement, Jumping, Sliding and Rolling):
| Section | Values (J Christ's for comparison) |
|---|---|
| ground | runSpeed 6.5 (7.5) · sprintSpeed 22 (15) · groundAccel 70 (55) · sprintAccel 40 (18) · groundDecel 55 (40) · groundTurnGrip 80 (70) · rotationSpeed 1080 (720) |
| air | gravity 30 (14) · fallGravityMultiplier 1.6 (1.3) · jumpCutGravityMultiplier 2.2 (2) · maxFallSpeed 50 (30) · jumpVelocity 12 (10) · maxAirJumps 1 · airJumpVelocity 11.5 (15) · airJumpRedirect 0.8 · airJumpBoost 2 (1) · airAccel 38 (40) · airControl 0.7 (0.75) · airFriction 0.3 (0.4) · coyoteTime 0.12 (0.14) |
| slide | slideMinEntrySpeed 4 · slideEntryBoost 9 (6) · slideBoostMaxSpeed 28 (18) · slideBoostCooldown 0.6 · slideFriction 5 (3) · slideSteering 45 (30) · slideMaxDuration 1.6 (1.8) · slideExitSpeed 5 (6) · slideJumpVelocity 12 (11) · slideJumpBoost 4 (3) |
| roll | rollSpeed 26 (24) · rollDuration 0.22 (0.24) · rollRampTime 0.02 · rollSteering 35 (40) · rollRecoveryTime 0.12 · airRollSpeed 22 (22) · airRollDownSpeed 4 (3) · airRollDuration 0.18 |

The result: a jump peaks about 2.4 m up in 0.4 s and comes down briskly (bouncy, not floaty). Hopping is about 3.4× his walk.

### 4.7 Elsewhere
Recoil propulsion: §7. The dash: §9. Dinosaur movement: §11.3.

## 5. Mud ball (LMB)
**Throw** (`MudAbility`):
- On LMB pressed, or every `mudThrowInterval` while it's held, if `gate.allows('mud')`:
  1. `gate.begin('mud', onCancel)` and `ability:used { variant: 'scoop' }`;
  2. after `mudWindup` (the scoop), the ball spawns, `ability:used { variant: 'throw', hand: 'R' }`;
  3. `gate.end('mud')`.
- **Aimed throw** (not hopping): from the shovel point toward the crosshair (`towardAim`), pitched up by `mudLob`, at `mudSpeed`.
- **Lead throw** (in `george.hop`): §6.
- **Projectile kind** `george.mudBall`, from one `mudKind(section)` with live getters: radius `mudRadius`, gravity `mudGravity`, straightTime 0, lifetime `mudLifetime`, `tint` mud brown `0x6b4423`, the default ball look. Its hit is `mudHit…` *(provisional: the brief gives the ball no damage; a light hit makes a direct hit readable)*.
- **`onImpact`:**
  - the world: a mud puddle at the point, on that surface's normal (§13);
  - a combatant: the hit, then a puddle on the ground below the hit point if there's ground within `mudDropReach` *(provisional; it lets "mud the enemy, hop in, splash" work)*;
  - expiry: nothing.
- **Props:** the shovel in `handR`, the bucket in `handL`. The scoop: the blade dips into the bucket (which tilts toward it) and comes out with a mud blob. The throw: an overhand fling; the blob leaves (the projectile takes over) and the blade is clean.
- **Status:** label "Mud", tint mud brown.

`george.mud`: mudSpeed 26 m/s · mudLob 8° [−10–30] · mudGravity 24 m/s² · mudRadius 0.22 m · mudLifetime 3 s · mudWindup 0.1 s [0–0.4] · mudThrowInterval 0.4 s [0.1–2] · mudHitDamage 3 % · mudHitKnockback 4 m/s · mudHitGrowth 0.4 · mudHitAngle 30° · mudDropReach 4 m

Puddle and splash values are in `george.puddle` (§13).

## 6. Mud-hop (signature)
**Throw → hop → splash.** George throws a puddle one hop ahead, the next hop is steered into it, and the landing splashes it.

**Lead throws** (`MudAbility`, while the motor is in `george.hop`):
- **Target:** where the *next* hop lands.
  - lead time = the current hop's remaining time + one nominal hop;
  - heading = the velocity's direction, turned toward the crosshair's horizontal direction by at most `mudLeadAim`;
  - point = feet + heading × speed × lead time, put on the floor with a raycast down (from 3 m above, 6 m long). No floor → an aimed throw instead.
- **Velocity:** a ballistic solve for flight time `tf = mudLeadFlight × lead time`: `v = Δ / tf + (0, ½ · mudGravity · tf, 0)`. Deterministic, and the puddle exists before he arrives.
- **Cadence:**
  - a fresh LMB press throws at once (after the windup);
  - while LMB is held, later throws leave exactly at hop takeoffs, every `mudHopEvery` hops (2: throw on one hop, splash at the end of the next). These skip the sim windup: the gate entry `mud` begins and ends on that tick;
  - `MudAbility.throwScheduled` is true during the hop before a scheduled takeoff, so the presenter plays the scoop then and the fling at the takeoff.
- Lead-thrown puddles are tagged as hop targets (`Patch.tag`, §13).

**Hop targeting** (inside `george.hop`, which queries the patch store through a `HopTargets` callback given at construction):
- **Candidates:** George's own mud puddles that are tagged as hop targets, on the floor, not spent, no older than `mudHopRecent`, within `mudHopMaxDistance` (horizontal) and within `mudHopAngle` of the heading (wishDir, or the velocity without input), with a clear line from 0.4 m above his feet to 0.4 m above the puddle.
  - Never: water patches, aimed-throw puddles, old puddles, wall puddles, anyone else's.
- **Choice:** the smallest angle off the heading, then the nearest.
- **When:** acquired only while `phase ≤ mudHopAcquire` and no target is held for this hop. If wishDir turns more than `mudHopBreakAngle` away from the puddle, it's dropped until the next hop.
- **While a target is held**, each tick:
  1. *Time:* the hop's remaining time becomes clamp(d / speed, nominal remaining × (1 − `mudHopFlex`), nominal remaining × (1 + `mudHopFlex`)), with d the horizontal distance to the puddle's centre. The phase rate follows, so the landing lines up with the puddle. If the clamp binds, the hop is steered but keeps its clamped length, and the next hop takes over.
  2. *Steer:* the sideways part of (direction to the puddle − velocity direction) is corrected by at most `mudHopAssist` m/s², on top of normal locomotion, so the player's input still moves him.
  3. Position is never set directly: no teleport, no snap.
- No candidate, too far, blocked, or steered away from: a normal hop.

**Splash:** the hop's landing inside the puddle splashes it (§13). Any landing in any of his own mud puddles splashes, assisted or not.

**Debug draw (F3):** the held target, the predicted landing point and the candidates.

**Timing at the defaults:** a 0.31 s hop at 22 m/s. A throw at a takeoff leads by 0.62 s (13.8 m), flies 0.44 s, and lands 0.18 s before he arrives. Keep `mudLeadFlight` below about 0.8 so the puddle is down in time.

`george.mudHop`: mudHopEvery 2 hops [1–4] · mudLeadAim 30° [0–90] · mudLeadFlight 0.7 [0.3–0.95] (share of the lead time) · mudHopRecent 2.5 s · mudHopMaxDistance 14 m · mudHopAngle 40° [5–90] · mudHopAcquire 0.6 [0–1] (share of a hop) · mudHopFlex 0.4 [0–0.8] · mudHopAssist 45 m/s² [0–150] · mudHopBreakAngle 70° [10–180]

## 7. Big Oink (RMB)
A shove *and* a recoil engine. The recoil is the point.

**Fire.** RMB pressed (or pressed within `oinkBuffer` before the recovery ends), `gate.allows('oink')` and a charge left. After `oinkStartup` (default 0, instant):
1. **Direction d:** the crosshair's direction with its pitch multiplied by `oinkPitchGain` (clamped to ±90°). The camera can only look 55° down, and the gain still lets a straight-down oink happen.
2. **Enemies:** every combatant whose chest is within `oinkRange` of the snout and within `oinkHalfAngle` of d is hit once: damage `oinkDamage`; knockback `oinkKnockback` and `oinkKnockbackGrowth`, scaled from 1 at the snout to `oinkEdge` at the range; direction d; launch angle = max(`oinkMinAngle`, d's elevation). No line-of-sight test: it's sound.
3. **Recoil:** r = −d × `oinkRecoil`; then r.y × `oinkVerticalScale`; then r × `oinkAirDecay`ⁿ, where n is the oinks since he last stood on the ground.
   - *Airborne:* if r.y > 0, v.y = max(v.y, 0) + r.y (a downward oink always lifts, even mid-fall); otherwise v.y += r.y. v.xz += r.xz.
   - *Grounded* (`ground`, `george.hop`, `slide`): r.y = max(r.y, `oinkGroundLift`), the same sums, then `requestState('air', { launched: true })`. Ground friction never eats the push, and no coyote jump follows.
4. `gate.begin('oink')` for `oinkRecovery`. Starting an oink cancels a mud scoop. `ability:used { ability: 'george.oink', x, y, z }` with the point at the cone's end.
5. **Charges:** `oinkCharges`. One refills every `oinkChargeTime`, one at a time, on the ground or in the air.

- Air jumps and air rolls are neither used nor refilled.
- **Chain, at the defaults:** falling at −10 m/s, three straight-down oinks lift him at 16.5, 12.4 and 9.3 m/s, about 8 m in all, and then the charges must refill. Aiming behind and down drives him forward and up, like a rocket jump; the decay stops endless climbing.
- **Presentation:** a quick head thrust, cheeks puffed, ears blown back; three translucent rings racing along d, a burst of short streaks and a snout puff, sized by `oinkWaveScale`. All pooled.
- **Status:** label `OINK ●●○` (a filled dot per charge); cooldown = the share of the next charge still to run.

`george.oink`: oinkStartup 0 s [0–0.2] · oinkBuffer 0.1 s [0–0.3] · oinkRange 9 m · oinkHalfAngle 35° [5–90] · oinkDamage 2 % · oinkKnockback 14 m/s · oinkKnockbackGrowth 0.6 · oinkEdge 0.5 [0–1] · oinkMinAngle 10° [0–60] · oinkRecoil 15 m/s · oinkVerticalScale 1.1 [0–3] · oinkGroundLift 4 m/s · oinkAirDecay 0.75 [0–1] · oinkPitchGain 1.5 [1–2] · oinkCharges 3 [1–6] · oinkChargeTime 1.1 s · oinkRecovery 0.22 s [0–1] · oinkWaveScale 1 (presentation)

## 8. Cry (1)
- **Start:** 1 pressed, the cooldown ready and `gate.allows('cry')` → `gate.begin('cry')` for `cryCastTime`, and the cooldown starts. He keeps moving: it's an upper-body action. The fountain's centre is his feet at the press.
- **Fountain:** `cryPatches` water patches at fixed offsets, in a sunflower spread. Patch i sits at angle i × 137.5° and radius `cryFountainRadius` × √((i + 0.5) / n), and appears at `cryCastTime × (i + 1) / (n + 1)`, when its drops land. A raycast down (from 2 m above that point, 4 m long) finds the floor; with no floor the patch is skipped. Deterministic, no `Math.random`.
- `ability:used { ability: 'george.cry', variant: 'start' }`. The patch views read the store.
- **Presentation:** he looks up, mouth wide, eyes squeezed shut; two tear jets arc from his eyes in a rising and falling fountain (pooled droplets, `cryParticles`), each droplet aimed at a patch point and timed to land as it appears, with a small splash where it lands.
- **The speed boost:** §13.
- **Status:** label "Cry", tint water cyan, the cooldown.

`george.cry`: cryCastTime 0.8 s [0.2–2] · cryFountainRadius 5 m · cryPatches 10 [1–24] · cryPatchRadius 1.4 m · cryPatchLifetime 6 s · cryActivationRadius 0.3 m [0–2] · cryBoostMultiplier 1.25 [1–2] · cryBoostDuration 1.5 s · cryCooldown 8 s · cryParticles 60 [10–200] (presentation)

## 9. Backflip Dash (2)
A movement state, `george.dash`, with phases timed by `timeInState`. `DashAbility` checks its cooldown and `gate.allows('dash')`, then `requestState`. The gate entry `dash` runs from entry to the end of the jet; the cooldown starts on entry.

| Phase | Physics | Presentation |
|---|---|---|
| flip, from the ground (`dashStartup`) | Horizontal velocity eases to `dashKeepHorizontal` of itself. On entry v.y = `dashFlipHop`, under normal gravity. At the end, v.y = `dashBounce` (the belly bounce). Profile low. | One full backflip, landing flat on his belly at about 80 %; the belly squashes, then springs back. |
| puff, from the air (`dashAirStartup`) | v.y is held at max(v.y, 0), with no gravity. | Curls up; a fart puff. |
| jet (`dashDuration`) | On entry: dir = the camera's forward, its pitch clamped to [`dashPitchMin`, `dashPitchMax`]; v = dir × `dashSpeed` (`dashAirSpeed` from the air). Each tick, dir turns toward the camera's forward at `dashSteer` °/s, the speed eases linearly to `dashEndSpeed` by the end, and gravity is × `dashGravityScale`. Profile low; facing = dir. | Head first like a flying tackle, arms forward, legs together; a fart jet behind (a cone of puffs and a streak). |
| recovery (`dashRecovery`) | Full gravity; air control × 0.5. A jump (the air jump) or Shift (an air roll) ends it early, and so does landing. | Uncurls, arms out. |

- **Contact (jet):** each tick, sweep a sphere of `dashHitRadius × body scale` from last tick's chest to this tick's (`combat.sweep`). The first combatant hit takes `dealHit` along dir, once per dash. Then a rebound: v = −dir × `dashRebound`, plus `dashRebound` upward, and recovery.
- **Wall** (touching, with the wall normal · dir < −0.5): a bonk. v = normal × 4 + 3 up, then recovery.
- **Ground** (grounded with dir.y ≤ 0, or grounded when the jet ends): → the core `slide`, velocity kept: a belly slide. Emit `movement:landed` and refill air jumps and rolls, because the slide skips the air state's landing.
- **Interruption:** `canBeInterrupted` is false during the flip, puff and jet, and true in recovery.
- **After:** `air` or `ground`. Air jumps and rolls are as they were (apart from the ground refill).
- **Travel:** about (dashSpeed + dashEndSpeed) / 2 × dashDuration, 13 m at the defaults, plus the slide.
- **Status:** "Dash", the cooldown. Tag DASHING during the jet. Shift and Ctrl hints read "Locked" during the flip and jet.

`george.dash`: dashStartup 0.3 s [0.1–0.8] · dashFlipHop 5 m/s · dashKeepHorizontal 0.2 [0–1] · dashBounce 4 m/s · dashAirStartup 0.06 s [0–0.3] · dashSpeed 32 m/s · dashAirSpeed 28 m/s · dashEndSpeed 26 m/s · dashDuration 0.45 s [0.1–1.5] · dashSteer 90 °/s [0–360] · dashGravityScale 0.15 [0–1] · dashPitchMin −15° [−60–0] · dashPitchMax 35° [0–80] · dashHitRadius 0.7 m · dashDamage 9 % · dashBaseKnockback 12 m/s · dashKnockbackGrowth 1 · dashLaunchAngle 30° · dashRebound 6 m/s · dashRecovery 0.3 s · dashCooldown 4 s

## 10. Cookie Meteor (3)
- **Start:** 3 pressed, the cooldown ready and `gate.allows('meteor')` → the cast (`meteorCastTime`, gate entry `meteor`), and the cooldown starts. He keeps moving: it's an upper-body action.
- **Target, chosen at the press:**
  - `combat.findInCone(chest, the crosshair's horizontal direction, meteorTargetAngle, meteorTargetRange, line of sight)`. Found → that combatant.
  - Otherwise, the floor under the point `meteorDefaultDistance` ahead along the crosshair's horizontal direction (a raycast down from 10 m above, 30 m long).
  - With no floor there either, the meteor falls along the same line until it strikes something.
  - Never anyone outside the range and cone: no map-wide targeting.
- **Forming**, during the cast: the cookie forms at spawn = impact point + `meteorHeight` up + `meteorSlant` back toward George, so it falls on a slant away from him. Its view grows it out of crumbs with a warm glow. George raises both hands (0–60 % of the cast), then slams them down (60–100 %).
- **Fall**, at the slam: a projectile of kind `george.meteor` (`look: 'hidden'`, gravity 0, straightTime = lifetime, radius `meteorSize / 2`, hit null), sent toward the impact point at `meteorFallSpeed`.
  - With a target, it re-aims at the target's feet each tick until `meteorLockTime` before arrival, then flies straight: it can be dodged.
  - The module keeps its projectile and checks `alive` and `serial` before touching it (the pool recycles slots).
- **Impact** (`onImpact`, on the world or a combatant):
  1. `combat.forEachInRadius(point, meteorBlastRadius)`, damage `blastDamage(d, R, meteorDamage, meteorEdge)`, launched outward at `meteorLaunchAngle`;
  2. `ability:used { ability: 'george.meteor', variant: 'impact', x, y, z }` and `combat:explosion { radius }` (the shared flash).
- **Look:** a thick chocolate-chip cookie: a golden-brown flat cylinder, dark chip bumps, a bite out of one edge. The impact: wedge fragments tumbling out (pooled, instanced), a burst of crumbs and a dust ring. Warm golden browns, so it never reads as mud (wet, dark) or water (blue).
- **Status:** "Cookie", the cooldown.
- The dinosaur's meteor is a second kind (§11.6), so a meteor in flight keeps the size it was cast with.

`george.meteor`: meteorCastTime 0.55 s [0.2–1.5] · meteorTargetRange 30 m · meteorTargetAngle 35° [5–90] · meteorDefaultDistance 14 m · meteorHeight 18 m · meteorSlant 6 m · meteorFallSpeed 35 m/s · meteorLockTime 0.3 s [0–1] · meteorSize 2.4 m · meteorBlastRadius 4.5 m · meteorDamage 12 % · meteorEdge 0.4 [0–1] · meteorBaseKnockback 11 m/s · meteorKnockbackGrowth 1.1 · meteorLaunchAngle 60° · meteorCooldown 5 s · meteorFragments 10 [0–24] (presentation)

## 11. Dinosaur Mode (4)
A true transformation: body, profile, hitboxes, attacks, camera, HUD and model all change, and all change back.

### 11.1 Phases (`DinoModeAbility`, in sim time)
```
pig ──4 (held waits)──▶ eating ──▶ growing ──▶ dino (dinoDuration) ──▶ ending ──▶ shrinking ──▶ pig (cooldown)
                                                 │ 4 again ─────────────▲
```
- **Start:** 4 held, pig form, the cooldown ready, grounded (`ground`, `george.hop` or `slide`), `gate.allows('dino')`, and `motor.canResizeBody(dino body)`. It's checked every tick while 4 is held, so it *waits*. If only the fit fails, the tile reads "No room" for 0.6 s.
- **Eating** (`dinoEatTime`): the motor state `george.transform`, which is in `busy`, so nothing else starts. Velocity eases to zero in 0.15 s; jump, dodge and slide are ignored; no drift. Presentation:
  1. he reaches back and pulls the toy dinosaur off his back (the prop goes from `back` to `handR`, 0–25 %);
  2. holds it up proudly (25–50 %);
  3. gulps it whole (50–75 %; the prop hides);
  4. his belly glows and wobbles (75–100 %).
- **Growing** (`dinoGrowTime`):
  - At its start, `GeorgeBody.setForm('dino')`: `motor.resizeBody(dino body)`, then `useTuning(dinoSet, { refill: true })`. The camera scale heads for `dinoCameraScale`.
  - If the resize fails (something moved in), he holds and retries for up to 0.5 s, then cancels back to the pig with no cooldown.
  - Presentation: a burst (green and gold rings, toy-block confetti). The pig rig swells to about 1.6×, the dino rig takes over behind the burst at about 40 %, and it grows to full size.
- **Dino** (`dinoDuration`, *provisional* 15 s): `george.transform` hands over to `ground`. The 4 tile shows the time left.
- **Ending:** the time runs out, or 4 again *(provisional)*. It waits while a combo step is in startup or active, while the roar runs, or while he's airborne, for up to `dinoExitGrace`; then the running attack is cancelled cleanly (gate entry ended, hit set cleared, speed factor back to 1).
- **Shrinking** (`dinoShrinkTime`, `george.transform` again): at its start, `setForm('pig')`. The pig capsule fits inside the dinosaur's, so it always fits. The profile goes back with a refill, and so does the camera. Presentation: a smaller poof, the dinosaur shrinks and the pig pops out, dazed for a beat; the toy reappears on his back with a sparkle.
- **Cooldown:** `dinoCooldown` (*provisional* 30 s), from the end of the shrink.
- **Respawn:** `reset()` makes him a pig at once (body, profile, camera with no blend, toy on the back). The cooldown keeps running.

### 11.2 Body, camera and hitboxes
- Dino body = pig body × `dinoScale`, read when he grows (`applies: 'next-action'`).
- Camera: `cameraScale()` returns `dinoCameraScale` from the growth to the shrink; the camera damps it over about 0.6 s, so it never pops.
- The aim origin and every George origin scale with the body (§3).
- The distances in `george.dinoAttack` are metres at `dinoScale` 2.8; they're multiplied by `dinoScale / 2.8` (a constant in the fighter's folder), so hitboxes follow the body if it's retuned.

### 11.3 Dinosaur movement
`dinoSet`, an overlay on George's base:
| Overlay | Dinosaur value |
|---|---|
| ground: runSpeed · sprintSpeed | `dinoRunSpeed` · `dinoSprintSpeed`, both × speedFactor |
| ground: groundAccel and sprintAccel · groundTurnGrip · rotationSpeed | `dinoAccel` · `dinoTurnGrip` · `dinoTurnRate` |
| air: gravity · jumpVelocity · maxAirJumps · airControl | `dinoGravity` · `dinoJumpVelocity` · `dinoAirJumps` (*provisional* 0) · `dinoAirControl` |
| slide: slideFriction | `dinoSlideFriction` |
| roll: rollSpeed and airRollSpeed | `dinoRollSpeed` |

- No hops: `BunnyHopAbility` only works as a pig. Shift is a heavy stomp-run (the core sprint).
- Presentation: a stomping walk with a body sway and the tail swinging against it; the stomp-run leans forward with the tail straight out; a jump is a heavy crouch and a landing with a dust ring; the slide is a belly slide; the roll is a tucked shoulder roll.

### 11.4 LMB: chomp and tail combo
The steps repeat: **chomp → tail L → tail R → chomp → …**
- **Timing:** each step is startup → active → recovery. A press after the current step's startup queues the next step (one at most), which starts when the recovery ends. With no press by `comboWindow` after the recovery, the next step is a chomp again.
- The gate entry `dinoAttack` runs during startup and active. `GeorgeBody.actionScale` = `attackMoveScale` for the whole step.
- **Chomp:** a sphere of `chompRadius` at feet + facing × `chompReach` + up × `chompHeight`, live during active. At active start, v += facing × `chompLunge`. The hit (`chomp…`) goes along facing.
- **Tail L and R:** during active, the tail sweeps a horizontal arc of `tailArc` centred on his front: from his right to his left (L), or back again (R).
  - The tail's angle at time t is a pure `tailAngle(step, t)`, used by both sim and presentation, as Breakdance shares its spin angle.
  - Each tick tests the ring sector swept since the last tick: horizontal distance from the hips within [`tailInner`, `tailReach`], height within `tailHeight` of the hips, angle within the swept sector.
  - Hit direction: the swing's tangent plus half the outward direction. The hit is `tail…`.
  - The body yaws with the swing in the view; the sim facing doesn't change.
- **No duplicate hits:** each step keeps a set of the combatant ids it has hit, cleared when the step starts.
- `ability:used { ability: 'george.dino', variant: 'chomp' | 'tailL' | 'tailR' }` at active start.

### 11.5 RMB: sustained roar
- **Start:** RMB held, no combo step in startup or active, and the roar's cooldown ready → gate entry `dinoRoar`, then `roarStartup` (the inhale). The roar lasts while RMB is held, up to `roarMaxTime`. `actionScale` = `roarMoveScale`.
- **Direction:** the crosshair's horizontal direction, its pitch clamped to ±20°.
- **Onset**, at the end of the startup: combatants within `roarRange` and `roarHalfAngle` take `roarDamage` and a knockback (`roarBaseKnockback`, `roarKnockbackGrowth`, `roarLaunchAngle`) along the direction. It's tuned well above Big Oink.
- **Sustained,** each tick: every combatant in the cone gets `push(dir × roarStrength × f × dt + up × roarLift × dt)`, with f going from 1 at the mouth to `roarEdge` at the range. No damage, no hitstun.
- **End:** on release, at `roarMaxTime`, or when Dino Mode ends. The cooldown `roarCooldown` starts then.
- **Presentation:** the head goes back on the inhale, then the jaw is wide, the head forward and the body braced and shaking. Wind streaks, leaves and dust stream down the cone (pooled), dust rolls off the ground, and a shockwave ring (`vfx/Shockwave`) marks the onset.

### 11.6 Enhanced Cry, Dash and Meteor
The same modules, reading the form at use time:
| Ability | In dino form |
|---|---|
| Cry | fountain radius and patch radius × `dinoCryScale`; bigger tears. The patches keep their scale after he shrinks; same boost. |
| Dash | speeds × `dinoDashSpeedScale`, jet time × `dinoDashTimeScale`, damage × `dinoDashDamageScale`, hit radius from the dino body. Animation: a crouch, the tail slams the ground for the bounce (no backflip), and the fart jet launches him head first. |
| Meteor | kind `george.dinoMeteor`: size and blast radius × `dinoMeteorSizeScale`, damage × `dinoMeteorDamageScale`; more and bigger fragments. |

Their statuses switch to the dinosaur icons.

`george.dino`: dinoDuration 15 s [5–60] *(provisional)* · dinoCooldown 30 s [0–120] *(provisional)* · dinoEatTime 0.9 s [0.3–2] · dinoGrowTime 0.5 s · dinoShrinkTime 0.45 s · dinoExitGrace 1.5 s · dinoScale 2.8 [1.5–4] (next-action) · dinoCameraScale 2.1 [1–4] · dinoRunSpeed 9 m/s · dinoSprintSpeed 15 m/s · dinoAccel 30 m/s² · dinoTurnGrip 45 m/s² · dinoTurnRate 360 °/s · dinoGravity 40 m/s² · dinoJumpVelocity 14 m/s · dinoAirJumps 0 [0–2] *(provisional)* · dinoAirControl 0.4 · dinoSlideFriction 8 m/s² · dinoRollSpeed 18 m/s · dinoCryScale 2.2 · dinoDashSpeedScale 1.25 · dinoDashTimeScale 1.3 · dinoDashDamageScale 1.6 · dinoMeteorSizeScale 1.8 · dinoMeteorDamageScale 1.5

`george.dinoAttack`: chompStartup 0.12 s · chompActive 0.1 s · chompRecovery 0.22 s · chompReach 2.6 m · chompHeight 2.8 m · chompRadius 1.4 m · chompLunge 6 m/s · chompDamage 10 % · chompBaseKnockback 10 m/s · chompKnockbackGrowth 1 · chompLaunchAngle 40° · tailStartup 0.14 s · tailActive 0.18 s · tailRecovery 0.28 s · tailArc 240° [60–360] · tailInner 1 m · tailReach 4.5 m · tailHeight 1.6 m · tailDamage 8 % · tailBaseKnockback 13 m/s · tailKnockbackGrowth 1.2 · tailLaunchAngle 30° · comboWindow 0.35 s · attackMoveScale 0.4 [0–1] · roarStartup 0.2 s · roarMaxTime 2.5 s [0.5–6] · roarRange 14 m · roarHalfAngle 40° [5–90] · roarDamage 5 % · roarBaseKnockback 16 m/s · roarKnockbackGrowth 1 · roarLaunchAngle 25° · roarStrength 45 m/s² · roarLift 6 m/s² · roarEdge 0.4 [0–1] · roarMoveScale 0.25 [0–1] · roarCooldown 3 s

## 12. Action rules and compatibility
**Who blocks what.**
- **Moves that own the body's movement** are movement states (`george.dash`, `george.transform`). They ignore jump, dodge and slide intents, and refuse interruption through `canBeInterrupted`.
- **`george.hop` is a gait,** not a move: anything can start from it.
- **Hand and mouth moves** ask the gate (`allows`, then `begin`/`end`). Recoveries aren't gated (except the oink's), so they can be cancelled.
- Ending Dino Mode early isn't a gate action.

```ts
// fighters/george/actionRules.ts
const HANDS = ['mud', 'oink', 'cry', 'meteor', 'dinoAttack', 'dinoRoar'] as const;
export const GEORGE_RULES = {
  mud:        { blocks: ['cry', 'meteor', 'dino'] },                                     // the scoop
  oink:       { blocks: ['mud', 'cry', 'meteor', 'dino'], cancels: ['mud'] },            // its recovery
  cry:        { blocks: [...HANDS, 'dash', 'dino'] },                                    // the cast
  meteor:     { blocks: [...HANDS, 'dash', 'dino'] },                                    // the cast, to the slam
  dash:       { blocks: '*', cancels: ['mud'] },                                         // flip or puff, and jet
  dinoAttack: { blocks: ['dinoRoar', 'cry', 'dash', 'meteor'] },                         // a step's startup and active
  dinoRoar:   { blocks: ['dinoAttack', 'cry', 'dash', 'meteor'] },
};
// definition: actions: { rules: GEORGE_RULES, busy: ['roll', 'airRoll', 'george.transform'] }
```
(`ActionGate.allows` skips an action's own entry, so `cry` listing itself is harmless.)

**Normal form.** ✓ starts · ✗ ignored · *waits*: starts once allowed, if the key is still held · *cancels*: ends the running move
| Running ↓ · starting → | Mud | Oink | Cry | Dash | Meteor | Dino | Jump · dodge · slide | Hop gait |
|---|---|---|---|---|---|---|---|---|
| nothing (idle, walk, air, slide) | ✓ | ✓ | ✓ | ✓ | ✓ | ✓ on the ground | ✓ | ✓ with Shift |
| hop | ✓ lead throws | ✓ launches him | ✓ | ✓ | ✓ | ✓ | ✓ | — |
| roll, air roll | ✗ | ✗ | ✗ | ✗ | ✗ | waits | motor rules | after |
| mud scoop | cadence | ✓ cancels | ✗ | ✓ cancels | ✗ | waits | ✓ | ✓ |
| oink recovery | ✗ | waits for it (buffer) | ✗ | ✓ | ✗ | waits | ✓ | ✓ |
| cry cast | ✗ | ✗ | — | ✗ | ✗ | waits | ✓ | ✓ |
| meteor cast | ✗ | ✗ | ✗ | ✗ | — | waits | ✓ | ✓ |
| dash: flip, puff, jet | ✗ | ✗ | ✗ | — | ✗ | ✗ | ✗ | ✗ |
| dash recovery | ✓ | ✓ | ✓ | ✗ cooldown | ✓ | ✗ airborne | jump and air roll end it | after |
| transform (eat, grow, shrink) | ✗ | ✗ | ✗ | ✗ | ✗ | — | ✗ | ✗ |

**Dinosaur form**
| Running ↓ · starting → | Combo (LMB) | Roar (RMB) | Cry | Dash | Meteor | 4 again | Jump · dodge · slide |
|---|---|---|---|---|---|---|---|
| nothing (moving, airborne) | ✓ | ✓ | ✓ | ✓ | ✓ | ends | ✓ (no air jump) |
| combo startup, active | queues the next step | ✗ | ✗ | ✗ | ✗ | ending waits | ✓ (slowed) |
| combo recovery | next step | ✓ cancels the recovery | ✓ | ✓ | ✓ | ends | ✓ |
| roar | ✗ | held | ✗ | ✗ | ✗ | ending waits | ✓ (slowed) |
| cry or meteor cast | ✗ | ✗ | — | ✗ | — | ending waits | ✓ |
| dash: crouch, jet | ✗ | ✗ | ✗ | — | ✗ | ending waits | ✗ |
| shrinking | ✗ | ✗ | ✗ | ✗ | ✗ | — | ✗ |

**The interactions the brief asks about**
| Situation | Result |
|---|---|
| Hopping with LMB held | lead throws and hop targeting (§6); both run |
| A mud ball already in flight | unaffected by whatever George does next (hop, dash, transformation); it lands and makes its puddle. At most `puddleMax` puddles; the oldest is recycled |
| Jumping toward a recent puddle | assistance only on hops, only toward his own recent lead puddles; any landing in his own puddle splashes |
| Big Oink while airborne | allowed with a charge; the decay grows with each oink in one airtime |
| Cry boost while hopping | raises `sprintSpeed` through the profile; he accelerates to the new cap and bleeds back after |
| Backflip Dash during movement | starts from `ground`, `george.hop`, `air` and `slide`; not from rolls (busy) |
| Cookie Meteor startup and recovery | the cast blocks hand moves, movement stays free; after the slam the meteor is on its own and nothing is locked |
| Dino Mode during another action | waits while a blocking move or roll runs; grounded only |
| Dino Mode running out mid-attack | deferred up to `dinoExitGrace`, then the attack is cancelled cleanly |
| Transforming with projectiles out | mud balls and meteors keep their kind and size; puddles and water patches keep their scale and lifetime; the hop target is dropped; oink charges and cooldowns keep running |

**Recovery and resources**
- **Hop:** never touches air jumps or air rolls.
- **Oink:** never uses or refills them. Its decay count resets on any grounded tick.
- **Dash:** leaves them as they were. A jet that ends in a belly slide refills them (the slide skips the air state's landing).
- **Transformation:** refills them at both swaps (`useTuning(…, { refill: true })`, on the ground anyway). The jump pips show the dinosaur's single jump.
- **Endings:** the dash and the transformation hand over to `ground` or `air`, whichever fits.
- **Respawn** calls every module's `reset()`:
  - his puddles and water patches are cleared;
  - pig form, pig profile, toy on the back;
  - a mud scoop is cancelled, and a meteor in flight is forgotten (it still lands; its blast is still his);
  - running states are dropped, and the gate is cleared;
  - cooldowns and oink charges keep running.

## 13. Surface patches (environment)
**The store** (`world/SurfacePatches.ts`, shared, sim, pure, with no fighter imports):
```ts
interface PatchKind {
  readonly id: string;
  readonly radius: number;     // live tuning, through getters
  readonly lifetime: number;
  readonly max: number;        // per owner; over it, that owner's oldest of the kind is recycled
}
interface Patch {
  alive: boolean; kind: PatchKind; ownerId: string; serial: number;
  age: number; scale: number; spent: boolean;
  floor: boolean;              // normal.y ≥ cos 50° at spawn; wall and ceiling patches are decorative
  tag: number;                 // free for the owner (George: 1 = a hop target)
  readonly position: Vector3; readonly normal: Vector3;
}
class SurfacePatches {
  readonly all: readonly Patch[];                       // a fixed pool of 64
  spawn(kind, point, normal, ownerId, scale = 1, tag = 0): Patch;
  tick(dt: number): void;                               // ages them; age ≥ lifetime, or spent → dead
  radiusOf(p: Patch): number;                           // kind.radius × scale, live
  /** The nearest live, unspent floor patch of a kind and owner that contains the point. */
  nearestFloor(point, kindId, ownerId, slack, maxRise): Patch | null;
  clear(ownerId?: string): void;
}
```
- Contains: horizontal distance ≤ radius + slack, and |dy| ≤ maxRise.
- Kinds read live tuning, so radius and lifetime changes apply to existing patches; `scale` is captured at spawn (a dinosaur's patches stay big).
- **The instance** belongs to `GroundPatchesAbility` (`george.patches`), which ticks it in its `fixedUpdate`. Other modules reach it with `ctx.module` at use time. It can move unchanged to a world service if the level or another fighter ever needs patches.

**Mud puddle lifecycle** (kind `george.mudPuddle`):
1. **Created** by a mud ball's impact (§5): at the impact point plus 2 cm along the surface's normal, facing along it.
2. **Lives** `puddleLifetime` (5 s). The view spreads it out over 0.15 s and shrinks it away over the last 0.4 s; the sim radius is full throughout.
3. **Ends** at its lifetime, when it's splashed (spent), or when it's recycled.
4. **Undefined on purpose:** puddles don't slow, trip or hurt anyone, don't mix with water, and don't affect other fighters. Later briefs will say more.

**Bubbling** (view, `fighters/george/vfx/PuddleView.ts`): one instanced disc mesh for all puddles (dark glossy brown, a lumpy rim) aligned to each normal, plus pooled bubble domes that swell and pop at `puddleBubbleRate` per puddle, offset deterministically from the patch's serial. No allocation per frame.

**Landing detection** (`GroundPatchesAbility`):
- It listens for George's landings: `movement:landed`, and `ability:used { ability: 'george.hop', variant: 'land' }`. It records the feet position.
- In its next `fixedUpdate` (at most one tick later) it calls `nearestFloor(feet, mudPuddle, 'george', body radius × 0.5, 0.6)`. Found → a splash.

**Splash:**
- One puddle per landing (the nearest), so overlapping puddles never double up.
- The puddle is spent, and the splash replaces it in the view *(provisional: a splash uses the puddle up)*.
- `combat.forEachInRadius(puddle + 0.4 m up, splashRadius × puddle.scale)`; damage `blastDamage(d, R, splashDamage, splashEdge)`; every combatant in range is launched outward from the puddle at `splashLaunchAngle`, once.
- `ability:used { ability: 'george.mud', variant: 'splash', x, y, z }`.
- **Look** (`vfx/MudSplash.ts`): an exaggerated crown of mud blobs flung up and out (pooled, instanced, ballistic in the view), a brown ring racing out to the radius, and drips.

**Water patches** (kind `george.waterPatch`, from Cry, §8): the same store. Radius `cryPatchRadius × scale`, lifetime `cryPatchLifetime`, at most 24 per owner. View: shallow glossy blue-cyan discs, a soft ripple ring about once a second, and small splashes under George's feet while he runs through.

**Speed-boost detection** (`GroundPatchesAbility`, each tick):
- *In water* = George is grounded (any grounded state) and `nearestFloor(feet, waterPatch, 'george', cryActivationRadius, 0.6)` finds a patch.
- In water → `boostLeft = cryBoostDuration`; otherwise `boostLeft −= dt`.
- `GeorgeBody.waterBoost = boostLeft > 0 ? cryBoostMultiplier : 1`. The profile's getters multiply `runSpeed` and `sprintSpeed` by it, so walking and hopping accelerate to the higher cap and bleed back afterwards through overspeed friction. Velocity is never set directly.
- Tag BOOST while it lasts.

`george.puddle`: puddleRadius 1.3 m · puddleLifetime 5 s [0.5–20] · puddleMax 8 [1–16] · puddleBubbleRate 2.5 Hz (presentation) · splashRadius 3 m · splashDamage 7 % · splashEdge 0.5 [0–1] · splashBaseKnockback 7 m/s · splashKnockbackGrowth 0.8 · splashLaunchAngle 55°

## 14. Look, props and animations
**Pig look** (`look.ts`, `ProceduralRig` parts, original):
- Pink skin (`#f4a6b8`); a big rounded head, about 40 % of his height, with a snout box and two dark nostrils, small triangular ears, round eyes and rosy cheeks.
- A round belly (wide chest and spine boxes) and short limbs.
- Outfit: a toy-blue tee with a yellow stripe and red sneakers. No logos.
- A tiny curly tail: three small boxes on the hips.

**Dinosaur look** (`dinoLook.ts`, a second rig with the skeleton override):
- A green, blocky body (`#4fae5c`) with a yellow belly plate and a row of yellow back plates; tiny arms; thick legs with three-toed feet; a long tapering tail on the `scarf1–3` chain.
- A big head that keeps his pink pig snout on a dinosaur muzzle, with white blocky teeth. The upper jaw is on `head` and the lower jaw on `neck`, so pitching the head opens the mouth.

**Props** (`Prop`):
- Shovel: a yellow handle and a red blade, in `handR`.
- Bucket: a blue pail with a handle and a mud surface, in `handL`.
- Toy dinosaur: a small green toy strapped to his `back`; it moves to `handR` while he eats it, then hides.
- In dino form the shovel and bucket scale out at the growth and come back at the shrink.

**Presenter** (`GeorgePresenter`): it holds both rigs, maps poses and plays actions from events. It only reads.
| Trigger | Animation |
|---|---|
| idle | breathing belly, looks around, now and then stirs the bucket with the shovel |
| walk (`run` pose) | a waddle; the bucket swings |
| `george.hop` | the hop arc (§4.2): feet together, squash and stretch, ears flapping, the bucket bouncing |
| jump, air jump | belly slap and fart puff (§4.3); never a flip |
| fall | arms up, legs kicking |
| slide | a head-first belly slide |
| roll, air roll | a round tuck |
| mud scoop, throw | the blade dips into the bucket / an overhand fling (upper body, over any legs) |
| oink | head thrust, cheeks puffed, ears back |
| cry | looks up, wailing, tear jets |
| `george.dash` | backflip → belly squash → head-first tackle → uncurl |
| meteor cast | both hands up with wiggling fingers, then a slam down |
| `george.transform` | the eat, grow and shrink sequences (§11.1) |
| dinosaur movement | §11.3 |
| chomp / tail L, R | head lunges and the jaw snaps shut / the body twists with the tail (from `tailAngle`) |
| roar | inhale with the head back, then jaw wide, head forward, body braced and shaking |

Upper-body actions blend through `ActionLayer` over the legs, as J Christ's do.

**VFX** (`fighters/george/vfx/`, pooled, driven by `ability:used` and sim state): fart puff, oink rings, mud splash, puddle view, tear droplets and water view, dash jet, meteor forming and fragments, transformation burst, roar wind.
- Budget: about 250 effect instances alive at most, all of George's effects together. No lights. Unlit materials, alpha or additive. Nothing allocated per frame.
- George's two rigs are two skinned meshes each; only one rig is visible, except for the moment of the swap.

## 15. HUD
He uses the shared HUD unchanged. His theme and indicators come through `FighterUi`, module statuses and icons.

**Theme**
| Form | accent | accent2 |
|---|---|---|
| pig | toy blue `#3f8efc` | toy yellow `#ffd23f` |
| dinosaur | dino green `#4cc46a` | toy red-orange `#ff6a3d` |

The decor has two theme colours plus white, so the four toy primaries are split across the two forms. Mud brown and water cyan appear as slot tints.

**`GEORGE_DECOR`** (`fighters/george/hud.ts`, in the `gui.md` §3 slots and rules, strokes only):
- **corner:** a chunky rounded L of toy-block outlines (two bricks with stud bumps); three mud-splat outlines (irregular blobs with drips) fading outward; a tiny dinosaur outline at (30, 30).
- **edge:** a rounded toy-block strip with studs every 12 units.
- **node:** a brick stud: two concentric circles.
- **panel:** a rounded corner bracket with two studs.
- **portraitFrame:** a rounded frame with mud drips from its top edge.
- **meterCap:** a brick end with a stud and a small splat.

**`GEORGE_DINO_DECOR`:** corner: a ridge of back plates along both edges, three claw scratches and a footprint · edge: zig-zag plates · node: a three-toed print · panel: a claw-mark bracket · portraitFrame: plates over the top · meterCap: a tail tip.

**Forms** (shared extension, §2): `forms.dino = { ui: GEORGE_DINO_UI, createPortraitSubject }`. `DinoModeAbility.form()` returns `'dino'` from the growth to the shrink, and the HUD swaps to the dinosaur's portrait, decor and colours.

**Icons** (`fighters/george/icons.ts`, strokes in 24 × 24):
- pig: a shovel with a mud blob · a snout with sound arcs · a teardrop fountain · a belly with a puff and speed lines · a chocolate-chip cookie · a dinosaur silhouette;
- dinosaur: an open jaw · roar arcs from a jaw · big tears · a dinosaur with a jet · a big cracked cookie · the dinosaur silhouette with a timer ring.

**Indicators**
| Input | Label (pig / dino) | Icon | Extra |
|---|---|---|---|
| LMB | Mud / Chomp, Tail | shovel / jaw | mud-brown tint; as a dinosaur it names the next combo step |
| RMB | `OINK ●●●` / Roar | snout / roar | the oink's dots and next-charge sweep; the roar's HOLD badge and cooldown |
| 1 | Cry | tears / big tears | cyan tint; cooldown |
| 2 | Dash | belly jet / dino jet | cooldown |
| 3 | Cookie | cookie / big cookie | cooldown |
| 4 | Dino | dinosaur | `timer` and a draining ring while transformed; "No room" when the fit fails; cooldown after |

LMB's and RMB's dinosaur statuses come through `DinoModeAbility.slotStatus()`.

**Tags:** MUD-HOP (a hop target held), BOOST, DASHING, DINO.

**Hints:** Shift reads "Hop" on the ground as a pig and "Stomp" as a dinosaur. Shift and Ctrl read "Locked" during `george.transform` and the dash's flip and jet.

## 16. Debug panel
Every section is fighter-scoped, so it's saved apart from Spidass's and J Christ's. Each is a collapsible `<details>` in the F1 panel, after his movement sections: Bunny hop, Mud ball, Puddles, Mud-hop, Big Oink, Cry, Backflip Dash, Cookie Meteor, Dinosaur Mode, Dinosaur attacks, Fart puff. Everything is live unless marked.

| The brief's setting | Key |
|---|---|
| walk speed · bunny-hop sprint speed | `ground.runSpeed` · `ground.sprintSpeed` |
| bunny-hop frequency · height | `hopRate` · `hopHeight` |
| acceleration · ground friction | `groundAccel`, `sprintAccel` · `groundFriction`, `hopFriction` |
| slide impulse · slide friction | `slideEntryBoost` · `slideFriction` |
| roll strength · air-roll strength | `rollSpeed` · `airRollSpeed` |
| jump · double jump · gravity · air control | `jumpVelocity` · `airJumpVelocity` · `gravity` · `airControl` |
| mud projectile speed, size · throw cadence | `mudSpeed`, `mudRadius` · `mudThrowInterval`, `mudHopEvery` |
| puddle lifetime, size · bubbling frequency | `puddleLifetime`, `puddleRadius` · `puddleBubbleRate` |
| splash damage, radius | `splashDamage`, `splashRadius` |
| mud-hop assistance · targeting distance | `mudHopAssist`, `mudHopFlex` · `mudHopMaxDistance` |
| sonic-wave strength, range · enemy knockback | `oinkKnockback`, `oinkRange` · `oinkKnockbackGrowth`, `oinkEdge` |
| self-recoil · vertical recoil scaling · recovery · cooldown | `oinkRecoil` · `oinkVerticalScale` · `oinkRecovery` · `oinkChargeTime`, `oinkCharges` |
| fountain radius · particle volume · patch lifetime · boost · boost duration | `cryFountainRadius` · `cryParticles` · `cryPatchLifetime` · `cryBoostMultiplier` · `cryBoostDuration` |
| backflip duration · belly bounce · propulsion · dash duration · steering · contact damage · airborne strength | `dashStartup` · `dashBounce` · `dashSpeed` · `dashDuration` · `dashSteer` · `dashDamage` · `dashAirSpeed` |
| travel distance | derived: (dashSpeed + dashEndSpeed) / 2 × dashDuration |
| meteor targeting range, angle · size · falling speed · damage · explosion radius · cooldown | `meteorTargetRange`, `meteorTargetAngle` · `meteorSize` · `meteorFallSpeed` · `meteorDamage` · `meteorBlastRadius` · `meteorCooldown` |
| transformation duration · dinosaur scale · movement speed · gravity | `dinoDuration` · `dinoScale` · `dinoRunSpeed`, `dinoSprintSpeed` · `dinoGravity` |
| chomp damage · tail damage · tail hitbox size · roar strength, duration | `chompDamage` · `tailDamage` · `tailInner`, `tailReach`, `tailHeight`, `tailArc` · `roarStrength` · `roarMaxTime` |
| ability scaling multipliers | `dinoCryScale`, `dinoDash…Scale`, `dinoMeteor…Scale` |

## 17. Damage values (defaults; all tunable)
| Move | Damage | Notes |
|---|---|---|
| Mud ball, direct | 3 % | *provisional* |
| Mud splash | 7 % at the centre, ×0.5 at the rim | 3 m |
| Big Oink | 2 % | 9 m cone, 35° |
| Backflip Dash | 9 % | once per dash |
| Cookie Meteor | 12 % at the centre, ×0.4 at the rim | 4.5 m |
| Dino chomp | 10 % | |
| Dino tail | 8 % each swing | 240° arc |
| Dino roar | 5 % at onset, then push only | 14 m cone |
| Dino dash | 14.4 % | × 1.6 |
| Dino meteor | 18 % | × 1.5, 8.1 m blast |

## 18. Tests
**Pure:**
- `SurfacePatches`: lifetimes, per-owner recycling, floor flag, `nearestFloor` (slack, rise, owner, kind, spent), live radius with captured scale.
- The mud-hop solve: the time-flex clamp and the ballistic lead velocity (it lands on the point after `tf`).
- The oink recoil: pitch gain, vertical scale, air decay, the ground lift.
- `tailAngle` and the swept-sector test (a target crossed between two ticks is hit once).
- The cry sunflower offsets (deterministic, inside the radius).

**Sim** (the motor harness, as in `jchrist.sim.test.ts`):
- His jump peaks lower and lands sooner than J Christ's; Spidass's and J Christ's sections are untouched by loading him.
- Hops: the gait starts only after the tap threshold; hopping is faster than walking; landings come at the hop rate; hops leave `airJumpsLeft` alone; Space from a hop is a ground jump with the air jump still available; roll, slide and running off a ledge (with coyote) all work from a hop.
- Mud-hop: with LMB held on a straight run, a lead puddle is landed in and splashes the dummy, with no position jump bigger than one tick's travel; no candidate → a normal-length hop; an aimed-throw puddle, an old puddle, a water patch and a puddle behind a wall are never targeted; steering away drops the target.
- Splash: one splash per landing even with overlapping puddles; the puddle is spent.
- Oink: a downward oink lifts him from a fall; a ground oink launches with no coyote jump afterwards; charges run out and refill; the decay lowers successive air oinks; the cone hits only inside its angle.
- Cry: patches appear at the offsets; standing in one raises the walk and hop caps, which fall back after the boost.
- Dash: the ground version flips before the jet and the air version doesn't; it hits once, rebounds; a wall bonks; landing becomes a slide and refills air jumps.
- Meteor: targets a dummy in the cone and ignores one outside it or out of range; the impact damages within the radius; a dinosaur meteor in flight keeps its size after he shrinks.
- Dino Mode: refused where it doesn't fit; the body, profile and camera scale change and change back; expiry mid-roar waits for the grace; respawn restores the pig at once; the combo runs chomp → tail L → tail R → chomp with one hit per target per step; the roar pushes the dummy without hitstun.

## 19. Open questions and provisional decisions
Recommendations for testing; change them freely.
1. **Dino Mode:** 15 s duration, 30 s cooldown, ended early by 4 again, no air jump, from the ground only.
2. **Puddles:** a splash uses the puddle up; any landing (hop or jump) in his own puddle splashes; a mud ball hitting a combatant leaves a puddle below it; a direct hit deals 3 %.
3. **Oink:** three charges, a 1.5× pitch gain so a straight-down oink is reachable, no line-of-sight test.
4. **Cry and Meteor** don't root him; the roar does 5 % at onset.
5. **Hop model:** a grounded gait with a drawn arc (§4.2). Revisit only if a physical arc becomes necessary for hurtboxes.
6. **Hop-target assistance** pulls only toward lead-thrown puddles, never aimed ones.
7. **Tiers:** George Alpha. Spidass and J Christ have no tier in the docs; `docs/characters/README.md` proposes Alpha for both.
8. **Dinosaur step height:** the 0.35 m autostep is shared by the collision section, so the dinosaur can't step over benches. If that feels wrong, `resizeBody` could carry a step-height override (a later shared change).
9. **HUD form swap:** a full `GameHud` rebuild. If the flash looks bad, switch to swapping CSS variables and decor in place (a `ui/` change).
