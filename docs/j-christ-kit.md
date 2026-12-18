# J Christ kit

The second fighter: a comedic, divine, ability-driven flyer. He runs on the same motor, input, camera, combat, HUD and panel as Spidass (`architecture.md` §4, `movement-system.md`, `combat.md`, `gui.md`).
- Everything here lives in `fighters/jchrist/`, except the small shared extensions in §2.
- Spidass's code, tuning and behaviour don't change. The one exception is an import path (§2).
- Each section ends with its tuning section: `key default`, with a range in brackets when it isn't 0 to about 3× the default. Every section is fighter-scoped (`jchrist.<id>`), so it is saved apart from Spidass's.

**Identity and tone.**
- He's the familiar robed, long-haired, bearded archetype, played as affectionate slapstick: he breakdances, surfs and throws a boomerang book.
- He's an original character. Don't copy any actor's portrayal, any specific painting, or the thumbs-up, winking "buddy" statue.
- The joke is the situation, never believers. No crucifixion imagery, blood or wounds.
- No cross inside a circle or wheel anywhere, in the model or the HUD: it reads as a hate symbol. Crosses are plain Latin crosses.

**Feel, next to Spidass.** He's slower on the ground and floatier in the air, and he gets his height from abilities. He must still respond instantly: lighter gravity, never slower inputs.

## 1. Definition and input map
| Input | Context | Move | Module (slot) |
|---|---|---|---|
| LMB press | book in hand | throw the book (§6) | `BookAbility` (primary) |
| LMB press | book out | recall it early | same |
| RMB press | flask in hand | throw the flask (§7) | `FlaskAbility` (secondary) |
| 1 | cross stowed | Ascend and draw the Holy Sword (§8) | `AscendAbility` (d1) |
| 1 again | sword drawn | return the cross to his back and end any remaining rise | same |
| Q / LMB | sword drawn | chop, press again for up to three strikes | same |
| Hold E / RMB | sword drawn | spin until release | same |
| 2 | | Water to Wine: swap the flask's mode (§7) | `WaterToWineAbility` (d2) |
| 3 hold | on the ground, book in hand | Breakdance (§9) | `BreakdanceAbility` (d3) |
| 4 | | Surf Mode for 20 s (§10) | `SurfAbility` (d4) |
| 4 again | surfing | get off early | same |
| Space (2nd) | in the air | cloud jump (§4) | core `air` state, J Christ presentation |

Movement keys (WASD, Shift, Ctrl, Space) work as for Spidass, with his own movement values (§4).

```ts
export const jchrist: FighterDefinition = {
  id: 'jchrist',
  displayName: 'J Christ',
  ui: { accent: '#f2c14e', accent2: '#f5ead0', portrait: { height: 1.85, distance: 1.5 }, decor: JCHRIST_DECOR },
  body: { radius: 0.4, standingHeight: 2.0, lowHeight: 1.0, tetherOrigin: 1.5 },
  capabilities: { sprint: true, slide: true, roll: true, airRoll: true },
  tuning: { /* §4 */ },
  actions: { rules: JCHRIST_RULES, busy: ['roll', 'airRoll'], busyExempt: ['toggle'] },   // §3
  abilities: {   // order matters: the channel and the transformation lock first in a tick
    d3: () => new BreakdanceAbility(),
    d4: () => new SurfAbility(),
    d1: () => new AscendAbility(),
    d2: () => new WaterToWineAbility(),
    primary: () => new BookAbility(),
    secondary: () => new FlaskAbility(),
  },
  createPresenter: (ctx) => new JChristPresenter(ctx),
};
```
- **Registry:** one line in `fighters/registry.ts`.
- **Selecting him:** choose J Christ from the character-select screen at startup or after pressing Esc, the Tab character wheel, or the F1 panel's Fighter picker (§2).
- **Ids:**
  - modules: `jchrist.book`, `jchrist.flask`, `jchrist.ascend`, `jchrist.waterToWine`, `jchrist.breakdance`, `jchrist.surf`;
  - movement states: `jchrist.ascend`, `jchrist.breakdance`.

## 2. Shared extensions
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

## 3. Action rules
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

## 4. Movement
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

## 5. Props and transformations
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

## 6. Book (LMB)
A sim entity like the drone (`Book.ts`, pure sim, no teleports), with a phase machine:
```
held ──LMB──▶ out ──(outTime, a wall, or LMB)──▶ back ──(within catch radius)──▶ held
```
- **Throw:**
  - It starts at the left-hand proxy: the chest point plus 0.35 m to his left, by facing.
  - Its velocity is the aim direction × `bookSpeed`.
  - `ability:used { variant: 'throw', hand: 'L' }`.
- **Out:**
  - Its velocity turns about +Y at `bookCurve` °/s, so it curves left. A negative value curves right.
  - Its scale eases from 1 to `bookMaxScale` over `bookGrowTime`.
  - It sweeps the world with radius `bookRadius × scale`. A wall sends it `back` at once.
  - LMB recalls it early.
- **Back:**
  - It steers toward the catch point (his chest, now) at `bookReturnSpeed`. Its heading turns at most `bookReturnTurn` °/s, so it swings round in an arc rather than reversing.
  - Its scale = 1 + (max − 1) × clamp((distance − catch radius) / `bookShrinkDistance`, 0, 1).
  - It ignores the world (it passes through walls), so it always comes home.
  - After `bookReturnTime`, its speed and turn rate double every second until it's caught.
- **Hits:**
  - A combatant inside the swept sphere is hit at most once per phase, so twice per throw at most.
  - Out: `bookDamage`, launched along the book's travel.
  - Back: `bookReturnDamage`, launched toward J Christ.
- **One book:** it's never duplicated. LMB while it's out only recalls. The gate entry `bookOut` holds from the throw until the catch.
- **Status:** label "Book", then "Recall" while out, then "Returning". `active` is true while it's out. Its tag is BOOK OUT.

`jchrist.book`: bookSpeed 22 m/s · bookCurve 70 °/s [−360–360] · bookOutTime 0.65 s · bookMaxScale 3.5 [1–6] · bookGrowTime 0.45 s · bookRadius 0.25 m · bookReturnSpeed 26 m/s · bookReturnTurn 300 °/s · bookReturnTime 2.5 s · bookShrinkDistance 6 m · bookCatchRadius 0.9 m · bookDamage 7 % · bookReturnDamage 4 % · bookBaseKnockback 9 m/s · bookKnockbackGrowth 0.9 · bookLaunchAngle 35° [0–90] · bookSpin 3 rev/s (presentation)

## 7. Flask (RMB) and Water to Wine (2)
**Mode.** `WaterToWineAbility` owns `mode: 'holy' | 'wine'`, starting at holy.
- 2 swaps it, then waits `toggleCooldown`.
- `ability:used { variant: mode }`.
- The gate only blocks it during Breakdance. The swap works mid-air, mid-slide and while the flask is out; it sets the next flask.

**Throw.** `FlaskAbility` reads the mode through `ctx.module(WATER_TO_WINE_ID)`.
- On RMB, if `gate.allows('flask')`:
  - It spawns that mode's kind from the right-hand proxy along the aim, with a small upward lob (aim pitch + 6°).
  - It begins `flaskOut` and emits `ability:used { variant: 'throwHoly' | 'throwWine', hand: 'R' }`.
- Both kinds come from one `flaskKind(section)` factory, reading live getters, with `look: 'hidden'`.
- On impact or expiry, it bursts:
  1. `combat.forEachInRadius` for `splashRadius`, with damage by `blastDamage(distance, radius, splashDamage, splashEdge)`;
  2. launched outward from the centre at `splashLaunchAngle`;
  3. then `ability:used { variant: 'splashHoly' | 'splashWine', x, y, z }`.
- The flask isn't there until the refill: `refillTime` after the burst, the gate entry `flaskOut` ends and the flask reappears in the hand.

**The two modes are different gameplay, not just colours:**

| | Holy water | Wine |
|---|---|---|
| Section | `jchrist.holyWater` | `jchrist.wine` |
| flaskSpeed | 30 m/s | 17 m/s |
| flaskGravity | 12 m/s² | 16 m/s² |
| flaskRadius | 0.2 m | 0.3 m |
| flaskLifetime | 2.5 s | 3.5 s |
| splashRadius | 3.5 m | 6 m |
| splashDamage | 6 % | 11 % |
| splashEdge | 0.5 × | 0.6 × |
| splashBaseKnockback | 8 m/s | 11 m/s |
| splashKnockbackGrowth | 0.8 | 1.1 |
| splashLaunchAngle | 50° | 60° |
| refillTime | 0.7 s | 1.3 s |

Both sections come from one schema, `flaskSection(id, label, defaults)`.

**Looks:**
- **Holy water:** luminous cyan liquid (`#5fd7ff`, emissive) and a few rising sparkles. The splash is a fast white-cyan ring with droplets.
- **Wine:** deep burgundy (`#7d1128`, warm rim glow), a larger flask silhouette, and a heavy, slower, darker splash.
- **The swap:** a 0.3 s swirl in the flask, with the liquid colour cross-fading. The HUD's swap flash (`gui.md` §18).
- The splash VFX lives in `fighters/jchrist/vfx/Splash.ts`: pooled, listening to `ability:used`.

**Status:**
- RMB: label HOLY WATER or WINE; icon flask or wine glass; tint cyan or burgundy; cooldown is the share of the refill still to run.
- The 2 tile: the swap icon, tinted with the current mode.

`jchrist.waterToWine`: toggleCooldown 0.4 s

## 8. Ascend and Holy Sword (1)
A movement state, `jchrist.ascend`, with three phases timed by `timeInState`. The module checks `gate.allows('ascend')` and its cooldown, then `requestState`. It works from the ground or the air.

| Phase | Physics | Presentation |
|---|---|---|
| startup (`ascendStartup`) | Horizontal velocity drops to `ascendKeepHorizontal` of itself, eased over the phase. Vertical velocity is held at max(vy, 0); no gravity. | Gathers: knees bend, arms sweep down. The aura ignites. |
| rise (`ascendDuration`) | On entry, vy = max(vy, `ascendLaunchSpeed`). Then vy accelerates at `ascendRiseAccel` up to `ascendRiseSpeed`, with no gravity. WASD drifts at `ascendDrift`, capped at `ascendDriftMax`. | He lifts one knee and draws the cross into both hands. Its crossbar becomes the guard of a broad blade of light. The full aura glows, and a light shaft trails below. |
| recovery (`ascendRecovery`) | Gravity eases back from 0 to full; air control is normal. Jump (an air jump) or Shift (an air roll) ends it early. | The aura fades. He keeps the sword drawn. |

- **Ceiling:**
  - In `postMove`, if the rise moved less than half of what it planned upward, something is overhead.
  - Go straight to recovery, with vy = 0. It never sticks or jitters against the ceiling.
- **Interrupting:** pressing 1 during startup or the rise goes to recovery. Nothing else interrupts it.
- **Gate** keeps `ascend` running until recovery starts. The separate `sword` action reserves both hand slots and the cross until stowed.
- **After:** `air`, with air jumps and rolls as they were. Ascend doesn't refill them.
- **Cooldown:** it starts on entry.
- **Status** shows Stow while equipped. Stowing works even during cooldown. The cooldown continues from the original lift.
- **Hints:** Shift and Ctrl read "Locked" during startup and the rise.

`jchrist.ascend`: ascendStartup 0.12 s [0–0.5] · ascendKeepHorizontal 0.15 [0–1] · ascendLaunchSpeed 12 m/s · ascendRiseSpeed 18 m/s [5–40] · ascendRiseAccel 60 m/s² · ascendDuration 0.7 s [0.1–2] · ascendDrift 8 m/s² · ascendDriftMax 3 m/s · ascendRecovery 0.35 s [0–1.5] · ascendCooldown 6 s [0–20] · ascendAura 1 [0–3] (presentation)

### Holy Sword
The draw takes 0.68 s. He pulls the wooden cross out beside his left shoulder. The upper shaft lengthens and sharpens into the blade, the lower shaft contracts into the grip, and the crossbar becomes the guard. Both hands close around the grip. Stowing reverses this path over 0.5 s, including when interrupted partway through a draw.

The sword stays equipped on landing. Press 1 at any point to put it away, cancel the current attack and restore the book and flask. An airborne book or flask finishes its flight normally.

- **Q or left click** starts a diagonal chop. Each additional press queues one follow-up, up to a reverse cut and a heavier overhead finisher. Holding the button gives one strike. Each grounded swing steps 0.52 m toward the aim direction, planting the foot just before impact. The first two strikes each take 0.60 s, with 0.32 s after each for a late follow-up. The finisher takes 1.32 times as long. Each hit checks a forward 116° arc halfway through the stroke.
- **Hold E or right click** to spin at 1.8 turns per second. The blade sweeps at chest height and stops dealing damage on release. A held button carries through the end of a chop.
- Both attacks work on the ground and in the air, reach 3.65 m, and skip allies and targets behind solid cover. F1 exposes the timing, reach, damage and knockback in the Ascend section.
- The local presenter reads attack time from the simulation. Remote presenters use draw, spin, ready and stow events, with each chop sent separately. Late joiners receive the current sword mode.

## 9. Breakdance (hold 3)
A channel. A movement state, `jchrist.breakdance`, plus the module that feeds it and fires the pages.
- **Start:** 3 held, `gate.allows('breakdance')`, grounded or sliding, the book in hand (`ctx.module(BOOK_ID).held`), and the cooldown ready. It's checked every tick while 3 is held, so it *waits*. Then `gate.begin('breakdance')` and `requestState`.
- **While held:**
  - The state ignores jump, dodge and slide intents. WASD drifts at `breakdanceMoveSpeed`.
  - The body spins at `windmillRate`. The spin angle is `timeInState × windmillRate × 2π` in both sim and presentation, so pages leave where the body points.
  - Every `pageInterval` of sim time, the module spawns a page from the book point.
    - Yaw: facing + spin angle + a jitter.
    - Elevation: `pageLift` + a jitter.
    - Jitter is deterministic, from the page index: `((i × 0.618) mod 1 − 0.5) × pageSpread`, and half of that for elevation. No `Math.random`.
- **Ends** when 3 is released, after `breakdanceMaxTime` (0 = no limit), or when the ground goes. New pages stop at once. Pages already out fly on until their lifetime ends.
  - `breakdanceRecovery` of getting up, with no drift.
  - Then `ground` (or `air`).
  - `gate.end`, and the cooldown starts.
- **Pages:** a pooled projectile kind, `look: 'sheet'` with an ivory tint. At the defaults, about 13 are in the air at once.
- **Presentation:**
  - A windmill: the body tilted about 70° from upright, legs in a V, circling.
  - The book stays in the left hand, open and fluttering.
  - The flask is tucked against his hip.
- **Status:** label "Breakdance", `hold: true` and the cooldown. Its tag is WINDMILL. Shift and Ctrl hints read "Locked".

`jchrist.breakdance`: windmillRate 1.6 rev/s [0.5–4] · pageInterval 0.06 s [0.02–0.5] · pageSpeed 16 m/s · pageSpread 25° [0–90] · pageLift 8° [−30–45] · pageGravity 3 m/s² · pageLifetime 0.8 s · pageRadius 0.25 m · pageDamage 1.2 % · pageBaseKnockback 3 m/s · pageKnockbackGrowth 0.3 · pageLaunchAngle 20° · breakdanceMoveSpeed 1.5 m/s [0–6] · breakdanceMaxTime 4 s [0–15] · breakdanceRecovery 0.2 s · breakdanceCooldown 2.5 s

## 10. Surf Mode (4)
A transformation and a temporary movement profile. It has no state machine of its own on the motor: he moves through the core states, reading the surf profile.

**Phases** (`SurfAbility`, in sim time):
```
off ──4──▶ mounting (surfMountTime) ──▶ riding (surfDuration) ──▶ ending ──▶ off (cooldown)
                                           │ 4 again ─────────────▲
```
- **Mounting:**
  - The gate entry `surfMount`. Movement goes on as normal.
  - At the end:
    1. `motor.useTuning(surfSet, { refill: true })`;
    2. if grounded, a hop of `surfMountHop`;
    3. the gate entry `surfing` begins.
- **Riding:**
  - `surfSet = overlayTuning(base, { ground, air, slide })`, built once at init. It maps:

    | Overlay | Surf value |
    |---|---|
    | ground: runSpeed · sprintSpeed · groundAccel · sprintAccel · groundTurnGrip · groundFriction | surfRunSpeed · surfSprintSpeed · surfAccel (both accelerations) · surfTurnGrip · surfGroundFriction |
    | air: gravity · jumpVelocity · airJumpVelocity · maxAirJumps · airAccel · airControl · airFriction | surfGravity · surfKickflipVelocity · surfOllieVelocity · surfAirJumps · surfAirAccel · surfAirControl · surfAirFriction |
    | slide: slideFriction | surfSlideFriction |
  - Jumps: one ground jump (the kickflip) and `surfAirJumps` air jumps (ollies): four in all by default. Landing refills them.
  - Roll and slide still work. A slide is a low carve, and its Ctrl hint reads "Carve".
- **Ending:** when the time runs out, or on 4 again.
  - If airborne, the profile stays until he lands or `surfExitGrace` passes, so a jump arc is never cut.
  - Then `motor.useTuning(null)` (clamping air jumps to his usual 1), the gate entry `surfing` ends, the dismount animation plays, and the cooldown starts.
- **Respawn:** `reset()` swaps the profile back at once, and the cross snaps to the back with no animation. `motor.reset` also swaps back, as a backstop.

**Presentation.** The module's `present()` drives `JChristPresenter` through a fighter-local interface; the presenter only reads.
- **Mount sequence:** about `surfMountTime`, an upper-body action over running legs:
  1. He reaches back over his right shoulder (0–25 %).
  2. He pulls the cross free; the prop switches from `back` to `handR` (25–40 %).
  3. He swings it overhead and flips it one turn (40–70 %); it morphs 0 → 1 during the flip.
  4. He drops it flat under his feet (70–90 %).
  5. He hops on (90–100 %). The rig root lifts by `boardHover` + the board's thickness.
- **Idle on the board:** the board floats `boardHover` above the feet and bobs by `boardBounce` at `boardBounceRate`. It rocks ±3°. He stands side-on, knees soft, arms loose.
- **Moving:**
  - Roll: the board rolls with sideways acceleration, up to `boardWeave`, and its yaw lags facing a little.
  - Pitch: it follows vertical speed.
  - He counter-leans, his arms balance, and the hem streams back. The board is never rigidly fixed to his feet: it lags, about 0.08 s critically damped.
- **Jumps, each distinct:**
  - ground jump: a kickflip (the board turns 360° about its long axis under his tucked feet);
  - air jump 1: an ollie (nose up, tail snap, level out);
  - air jump 2: a pop shove-it (the board spins 180° flat);
  - air jump 3: a "heavenly 360" (a 360° flip and spin, with a gold ring flash).
  - The trick is chosen by the jump index: the surf profile's `maxAirJumps` (`surfAirJumps`) − `airJumpsLeft` after the event. Further jumps, if `surfAirJumps` is raised, reuse the ollie.
- **Dismount:** the board slows its bob and levels. He steps off backward (on the ground) or kicks it up (in the air) and catches it in `handR`. It morphs 1 → 0, swings over his shoulder and settles into `back` over `crossReturnTime`.
- **HUD:**
  - The 4 tile shows `timer` (the seconds left) and a draining ring.
  - The Space key shows four jump pips (`gui.md` §18).
  - His card's tag is SURFING.

`jchrist.surf`: surfDuration 20 s [5–60] · surfCooldown 12 s · surfMountTime 0.6 s [0.2–1.5] · surfMountHop 4 m/s · surfRunSpeed 11 m/s · surfSprintSpeed 22 m/s · surfAccel 35 m/s² · surfTurnGrip 55 m/s² · surfGroundFriction 0.6 1/s · surfAirAccel 45 m/s² · surfAirControl 0.9 [0–1] · surfAirFriction 0.1 1/s · surfGravity 16 m/s² · surfKickflipVelocity 12 m/s · surfOllieVelocity 11 m/s · surfAirJumps 3 [0–5] · surfSlideFriction 1.5 m/s² · surfExitGrace 1.5 s · boardHover 0.3 m [0–1] · boardBounce 0.06 m · boardBounceRate 1.2 Hz · boardWeave 12° [0–30] · crossReturnTime 0.5 s

## 11. Look and animations
**Look** (`look.ts`, `ProceduralRig` parts, original):
- **Skin:** warm medium brown.
- **Hair** falls in dark brown, centre-parted locks to the shoulders. A short beard and split moustache frame the face.
- **Robe** wraps over the right shoulder in ivory folds, with gathered sleeves and a burgundy and ochre belt. Overlapping panels on each thigh and shin let the gold-trimmed hem swing with the stride.
- **Mantle** runs from a gold clasp on the right shoulder to the left hip in a narrow burgundy strip. The `scarf1–3` chain becomes its trailing end behind him.
- **Sandals:** brown soles, two thin straps, and the toes showing.
- **Props:** the strap across the chest, the cross on the back (§5), the book (burgundy leather, gold edges, a small gold Latin cross on the cover, ivory page block) and the flask (round-bottomed glass, a cork, glowing liquid).

**Presenter** (`JChristPresenter`): it maps poses and plays actions from events. It's read-only.

| Trigger | Animation |
|---|---|
| idle, now and then | glances down at the book and turns a page (upper body) |
| run, sprint | an easy stride; the robe hem and mantle stream; the book and flask swing low |
| `jump`, `fall` | the soaring pose (§4); falling, the arms ease out and the hem billows |
| `movement:airJumped` | `cloudLift` and the cloud (§4); while surfing, the trick instead (§10) |
| slide | a knee slide on the robe, leaning back |
| roll, air roll | a tucked roll that keeps the props tight |
| `jchrist.ascend` | gather, draw the sword, settle into guard (§8) |
| `jchrist.breakdance` | the windmill loop (§9) |
| book throw / catch | a left-arm backhand frisbee whip / a one-handed catch, absorbing |
| flask throw | a right overhand lob |
| toggle | lifts the flask to eye level, a quick swirl |
| surf | stance, weave and tricks (§10) |

## 12. HUD
He uses the shared HUD unchanged. His theme and indicators come through `FighterUi`, module status and icons.

**Theme.** Accent gold `#f2c14e`; accent2 ivory `#f5ead0`. Burgundy appears in the wine tint only.

**`JCHRIST_DECOR`** (`fighters/jchrist/hud.ts`), in the `gui.md` §3 slots and rules:
- **corner:**
  - two concentric gold quarter-arcs (r 90 and 150), like a halo seen edge-on;
  - nine short ivory rays between them (r 100–130), a sunburst;
  - fine double lines along both screen edges to 200 px;
  - a small Latin cross (12 × 18 px) at (28, 28).
  - Opacity 0.6, 0.35 and 0.25, from the inside out.
- **edge:** a gold hairline over an ivory one, 2 px apart, with a small diamond at the middle and a tiny Latin cross at each end.
- **node:** a four-pointed sparkle.
- **panel:** a filigree L-bracket with a quarter-circle inset and a dot.
- **portraitFrame:** a thin gold halo arc over the top of the frame, and small corner brackets.
- **meterCap:** three tapered rays fanning from the tip (the middle one ivory) and a diamond at the end.
- **Never:** a cross inside a circle or wheel, stained glass, church arches.

**Icons** (`fighters/jchrist/icons.ts`, strokes in 24 × 24):
- book: a closed book with a small cross;
- flask: a round-bottomed flask with a cork;
- wine glass;
- Ascend: an upward arrow with rays;
- the swap: two curved arrows round a drop;
- Breakdance: an upside-down figure, legs in a V, with motion arcs;
- Surf: a cross whose lower beam flares into a board.

**Indicators** (generic behaviour, `gui.md` §18):

| Input | Label | Icon | Extra |
|---|---|---|---|
| LMB | Book / Recall / Returning | book | |
| RMB | HOLY WATER / WINE | flask / wine glass | tint cyan / burgundy; refill sweep |
| 1 | Ascend / Stow | ascent arrow / sword | cooldown when stowed |
| Q / LMB with sword | Chop / Chop 1 / Chop 2 / Smash | sword | current combo stage |
| E / RMB with sword | Hold Spin | spin | held until release |
| 2 | Water to Wine | swap | tinted with the current mode; swap flash on change |
| 3 | Breakdance | windmill | HOLD badge; cooldown |
| 4 | Surf | cross-board | `timer` seconds and a draining ring while riding; cooldown after |

**Tags:** BOOK OUT, ASCENDING, HOLY SWORD, SPINNING, WINDMILL, SURFING.

**Hints:**
- the Ascend and Breakdance states: Shift and Ctrl read "Locked";
- Surf: Ctrl reads "Carve".

## 13. Damage values (defaults; all tunable)
| Move | Damage | Notes |
|---|---|---|
| Sword combo | 8 %, 8 %, 16 % | stronger launch on the third hit |
| Sword spin | 5 % | per pass |
| Book, out | 7 % | knockback along its travel, 35° |
| Book, back | 4 % | knockback toward him |
| Holy water splash | 6 % at the centre, ×0.5 at the rim | 3.5 m |
| Wine splash | 11 % at the centre, ×0.6 at the rim | 6 m, slower flask |
| Breakdance page | 1.2 % each | about 16 a second |

## 14. Tests
- **Pure:** `overlayTuning` (overrides are live, the rest falls through live, nothing is copied); `crossBoardShape` (its ends and continuity); the page jitter (deterministic, within the spread); `ActionGate` (blocks, `*`, cancels, busy states).
- **Sim** (the motor harness, as in `abilities.sim.test.ts`):
  - his jump peaks higher and lands later than Spidass's, and Spidass's values are untouched;
  - the book comes back to a moving catch point, never teleports, hits once per phase, and a wall sends it back;
  - holy and wine differ in speed and splash radius;
  - Ascend cancels horizontal speed, rises, stops at a ceiling and hands over to `air`;
  - Breakdance spawns pages only while held, and its locks clear on release;
  - Surf gives four jumps, expiry in the air waits for landing or the grace, and respawn restores the base profile.
