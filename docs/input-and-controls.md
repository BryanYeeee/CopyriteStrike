# Input and controls

## 1. Default bindings (`src/input/bindings.ts` is authoritative)
| Action id | Default codes | Notes |
|---|---|---|
| `move.forward` / `move.back` / `move.left` / `move.right` | KeyW / KeyS / KeyA / KeyD | camera-relative |
| `jump` | Space | jump / double jump |
| `sprintDodge` | ShiftLeft, ShiftRight | hold = sprint, tap = dodge roll |
| `slide` | ControlLeft, KeyC | Ctrl per design; C is the safe alternative (§5) |
| `ability.primary` / `ability.secondary` / `ability.tertiary` | Mouse0 + KeyQ / Mouse2 + KeyE / Mouse1 | LMB / RMB / MMB. Q and E are keyboard aliases for primary and secondary. Spidass: `spidass-kit.md` §1 |
| `ability.q` / `ability.e` | — | reserved slots; use only through separate rebindable slot actions |
| `ability.d1` … `ability.d6` | Digit1 … Digit6 | Spidass uses 1–4; 5–6 reserved |
| `ability.d7` / `ability.d8` / `ability.d9` / `ability.d0` | — | unbound; their keys spawn enemies |
| `training.spawnSmall` / `training.spawnMedium` / `training.spawnLarge` | Digit8 / Digit9 / Digit0 | Colosseum only; read from the `InputFrame` (`arena-horde.md`) |
| `training.spawnPack` | Digit7 | Colosseum only: a Gnasher pack (`gnashers.md`) |
| `training.spawnJake` | Minus | Colosseum only: Rattlesnake Jake, one at a time (`rattlesnake-jake.md`) |
| `debug.panel` | F1 | handled on keydown; works while paused |
| `debug.hud` | F2 | |
| `debug.draw` | F3 | master toggle for debug draw |
| `debug.respawn` | F4 | |
| `training.resetDummy` | KeyP | resets the training dummy; dispatched on keydown like the debug keys |

- Bindings are a plain data object `Record<ActionId, string[]>`. An action can have several codes. A rebinding UI can persist this object later.
- Keys are matched with `KeyboardEvent.code` (physical and layout-independent; Shift doesn't turn Digit1 into "!"). Mouse buttons use the codes `Mouse0` (left), `Mouse1` (middle) and `Mouse2` (right).
- Fighters never mention keys, only `AbilitySlot`s. The `ability.<slot>` action feeds that slot.

## 2. Pipeline
DOM events → `InputManager` (held set, latched edges, mouse delta) → `sampleTick(cameraYaw, cameraPitch, cameraPosition)` once per tick → `InputFrame` → `IntentResolver` (movement) and slotted abilities.

```ts
interface ButtonState { held: boolean; pressed: boolean; released: boolean; heldTime: number }
interface InputFrame {
  move: { x: number; y: number };    // x right, y forward; diagonal normalized to length 1
  cameraYaw: number;                  // radians, sampled at tick start
  cameraPitch: number;
  cameraPosition: Vector3;            // world; the aim ray starts here (combat.md §6)
  button(action: ActionId): ButtonState;
}
```
- `pressed` and `released` are each true on exactly one tick, even when the event happened between ticks or a frame runs several ticks. A press and release within one tick sets both.
- `heldTime` accumulates in sim time.
- Mouse delta is consumed per *render frame* by the camera, not per tick.
- Debug actions are dispatched straight from keydown as events (`debug:*`), so they work while the sim is paused.
- The GUI reads `InputManager.isHeld(action)` at render time for the keystroke displays (`gui.md` §12–13). The sim only ever sees `InputFrame`.

## 3. Movement intents (`movement/intents.ts`)
```ts
interface MovementIntents {
  wishDir: Vector3;          // world, horizontal, unit (zero when there's no input)
  wishMag: number;           // 0..1
  cameraForward: Vector3;    // full 3D, for abilities (anchor search, future flight)
  jumpHeld: boolean; slideHeld: boolean; sprintHeld: boolean; sprintConfirmed: boolean;
  consume(action: 'jump' | 'slide' | 'dodge', window: number): boolean;
}
```
- `wishDir = normalize(forward·move.y + right·move.x)`, where forward = (−sin yaw, 0, −cos yaw) and right = (cos yaw, 0, −sin yaw).
- **Tap vs hold on `sprintDodge`** (`TapHoldResolver`, threshold `input.tapThreshold`):
  - `sprintHeld` is true from the first held tick. This *optimistic sprint* means there's no activation delay.
  - A release with `heldTime < tapThreshold` pushes `dodge` into the ActionBuffer, so the roll fires on release.
  - `sprintConfirmed` (held ≥ threshold) is used only by presentation (the sprint-lean blend), so a tap never flashes the sprint pose.
  - Tradeoff: a dodge costs the length of the tap itself (≈ 80–120 ms) in latency. That's the standard price of hold-to-run/tap-to-roll on one key (Souls-likes do the same), and it rules out accidental rolls. The optimistic sprint during the tap window is harmless (≤ 0.18 s of extra acceleration).
- **ActionBuffer** records the sim-time press of `jump`, `slide` and `dodge`. `consume(action, window)` returns true *once* if the press is within `window` and hasn't been consumed yet. Windows: jump → `air.jumpBufferTime`; slide and dodge → `input.actionBufferTime`.

## 4. Pointer lock, focus, panel isolation
- Clicking the canvas calls `requestPointerLock({ unadjustedMovement: true })` (raw mouse, no OS acceleration), falling back to a plain request if that's rejected. The click that acquires the lock is swallowed: it never becomes an ability press.
- Mouse buttons reach abilities only while the pointer is locked.
- Esc or loss of pointer lock opens the pause menu during play. Resume recaptures the mouse. Fullscreen Lock also requests fullscreen and keyboard capture where available. Exit to Start Screen ends the round and returns to the title. Solo games freeze while paused. Shared training keeps running for other players.
- Tab swings the camera in front of the current fighter and releases the cursor over the roster. Click a portrait to switch immediately. The arrow keys and mouse wheel browse the roster, and Enter selects the highlighted fighter. Tab backs out without switching. Both selecting and backing out during play restore pointer lock. Esc opens the pause menu during a match. The simulation continues while the picker blocks movement, attacks and mouse look.
- On `blur` or `visibilitychange` → hidden, all held state is cleared (no stuck keys) and the mouse delta is dropped.
- Opening the panel releases pointer lock. Keyboard movement keeps working, so you can tune and test at once, except while focus is in a text or number field or a `<select>`: InputManager ignores those key presses (releases are always processed). Sliders, checkboxes and buttons don't block keys. Mouse events that target the panel never reach the game.
- Discard absurd mouse deltas (more than 400 px in one event): browsers occasionally spike under pointer lock.

## 5. Browser defaults and hazards
**Suppressed with `preventDefault`:** keydown for every bound key (Space scroll, F1 help, F3 find, Ctrl+S/D/A, …), `contextmenu`, middle-button mousedown (autoscroll), mouse buttons 3/4 (back/forward navigation), `wheel` while locked.

**These can't be suppressed:**
- **Ctrl+W and Ctrl+Shift+W close the tab or window** in Chrome, Edge and Firefox. Slide (Ctrl) + forward (W) + sprint (Shift) produces exactly those combinations. Mitigations, all part of phase 1:
  1. A `beforeunload` guard while playing (`input.confirmLeave`, on by default), so the browser asks before closing.
  2. A "Fullscreen" button on the play overlay: `document.documentElement.requestFullscreen()` + `navigator.keyboard.lock()` (Chromium only). In that mode the page receives Ctrl+W.
  3. `KeyC` is bound to slide as well.
- **Windows Sticky Keys:** five Shift taps open the Sticky Keys prompt, and rapid dodge-rolling will trigger it. The fix is on the OS side: Settings → Accessibility → Keyboard → Sticky keys → turn off the keyboard shortcut. The play overlay mentions this once.
- **Ctrl+1** (4V4T4R's backward element cycle) is a browser tab shortcut. `Digit1` is bound, so the page cancels its keydown; synthetic keys confirm that much (T63), but no real Chrome or Firefox tab check has been recorded. **C+1** does the same thing and is the fallback.
- Esc always releases pointer lock.
- Never bind F5, F6, F11 or F12.

## 6. `input` section (common)
| Key | Unit | Default | Range | Notes |
|---|---|---|---|---|
| tapThreshold | s | 0.18 | 0.08–0.4 | Shift tap vs hold |
| actionBufferTime | s | 0.15 | 0–0.4 | slide / dodge buffer |
| confirmLeave | bool | true | | beforeunload guard |
| rawMouse | bool | true | | takes effect on the next pointer lock |


## 4V4T4R

The full kit is in `characters/4v4t4r.md`. LMB = LMB or Q, RMB = RMB or E. Tap and hold split at 0.18 s.

| Element | LMB | RMB | Key 2 | Space held in the air | Shift held |
|---|---|---|---|---|---|
| Air | wind slashes | tap: windbox · hold: inhale, release to fire | glide (Shift dives) | jetpack (no air jump) | air scooter; Space sends the ball on |
| Water | wave; hold for a stream | freeze the waves, or thaw the ice | Bloodbend: lift, or slam an airborne enemy | — | water surf |
| Earth | stomp up a wall (up to 4); hold to raise it under you or grow it | tap: kick or punch the aimed wall · hold: pull it overhead, release to throw | — | — | rock surf |
| Fire | alternating fire punches | clap ring; from high up, a fire dive | lightning strike | hover | flame glide |

- **1** cycles Air → Water → Earth → Fire. Hold Ctrl or C to go backward.
- **3** is the current element's stance. It lasts across switches and changes other elements' moves.
- **4** is Avatar State: WASD fly, Space up, Ctrl down. Hold LMB to stream all three elements, or RMB to rebuild the rings; the button pressed first wins. 1–3 are off. 4 again ends it.
- Soul sight is always on. P resets the dummies.

## M-Man

The full kit is in `characters/m-man.md`. LMB = LMB or Q, RMB = RMB or E. RMB tap and hold split at 0.18 s.

| Key | On foot or flying | Zooming (RMB held) | Carrying an enemy |
|---|---|---|---|
| WASD | float; strafing lies him on his side | steer with the mouse | as zoom |
| Space | tap: jump · hold: fly toward the camera | — | — |
| Shift | hold: sprint (boost in flight) · tap: directional dodge | — | — |
| LMB | tap: jab · hold: six-punch loop | fly-by punch; in the accel phase, the timed throw | launch punch |
| RMB | tap: burst, or flank an enemy | release: drift to a stop | release: throw them up |
| 1 (hold) | laser eyes | laser while flying | heat vision |
| 2 | Meteor Dive | Meteor Dive | dive with them |
| 3 | Sky Breaker (airborne) | Sky Breaker | spike |
| 4 (hold) | Music Man | — | — |

LMB while primed behind a flanked enemy smashes. P resets the dummies; F8 spawns or clears enemies; in the Colosseum 8, 9 and 0 spawn a small, medium or big one, and 7 a Gnasher pack.

## F&J

The full kit is in `characters/f-and-j.md`. LMB = LMB or Q, RMB = RMB or E. Movement keys move both; the double jump is J's hand throwing F.

| Key | F leads | J leads |
|---|---|---|
| LMB (hold) | sword combo; J's big attacks need it held | flurry |
| RMB, grass | hold: snare and pin · tap (under 0.2 s): yank to J | hold: spin the ball · release: throw |
| RMB, night | haste | grab and hammer |
| RMB, demon | hold: charge · release: Blood Cleave | hold: twirl the bat · release: swing |
| 1 | be J (the camera turns 45°) | be F |
| 2 | next sword | next shape; right after a bat or hammer hit, F follows it up |
| 3 | Aww Yeah punch | load F; LMB fires him, RMB or 3 cancels, 1 swaps in flight |
| 4 | the Suit | Blue Form |

- **The Suit:** LMB and RMB punch left and right (in the air: a ground punch), both held is a thunderclap, Space held is an elbow drop. 4 ends it.
- **Blue Form:** WASD fly, Space up, Ctrl down, Shift faster. LMB flurry, hold RMB for the arms. 4 ends it.
