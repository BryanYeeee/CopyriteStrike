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
| `ability.d1` … `ability.d0` | Digit1 … Digit0 | Spidass uses 1–4; 5–0 reserved |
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
- When the lock is lost (Esc) and the panel is closed, the character-select screen appears. The sim keeps running. Choose the current fighter and press Play to resume; choose another and confirm to switch fighters in place. The new fighter keeps the player's current position and facing, while movement state, the dummy and active projectiles reset.
- Tab opens the 10-slot radial fighter wheel without releasing pointer lock. Available fighters occupy neighboring slots for quicker switching; empty slots are inactive placeholders. Move the mouse around the circle to highlight portraits; the highlighted fighter's name appears in the center of the wheel. Click (LMB) or press Enter to confirm; Left/Up and Right/Down also cycle between available fighters. Tab closes without switching. Esc still releases pointer lock and returns to the character-select screen. Movement and camera-look input are suppressed while the wheel is open.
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

| Element | LMB / Q tap | LMB / Q hold | RMB / E tap | RMB / E hold | Key 1 |
| --- | --- | --- | --- | --- | --- |
| Air | Windburst and shove | Charge a damage-free shove or upward launch | Dodge upward and backward | — | Deploy or fold glider while airborne |
| Fire | Fireball and burn | Charge, then release to launch an area fireball | Sight-blocking fire ring | — | Toggle Lightning bolts and shock ring |
| Water | Water Ball and slow | Rapid Water Balls | Heal aimed ally or self on empty aim | Heal aimed allies in pulses | Toggle Blood root on tap and damage on hold, with healing disabled |
| Earth | Boulder, or shove an aimed placed wall | Push an aimed wall, otherwise rapid boulders | Place or replace one wall | — | Toggle Metal shots and walls |

Hold Windburst to charge, then release to push visible enemies in an 80° cone up to 18 m away. Aim at the ground on release to launch straight up instead. Both scale with charge and have no cooldown.

While gliding, steer with WASD or turn the camera to change course while coasting. Hold Shift to dive with the glider open and build speed. Release Shift to level out, or look up as you pull out to trade speed for altitude. Press 1 to fold the glider.

Holding Blood Control immobilizes the targeted enemy between damage pulses until you release or aim away. Blood Control locks the caster in place from the moment you press **LMB / Q**, even in the air. You can still aim. Release the button or switch techniques or elements to move again.

In Earth or Metal, press **RMB / E** to place one 6 m wide, 4.5 m tall wall at the crosshair. In open air it appears 3.4 m ahead. A successful cast replaces your previous wall immediately. Holding the button does not repeat the cast. There is no cooldown.

Aim at the wall and hold **LMB / Q** to push it at 10 m/s. Release to stop. Tapping shoves the wall 4 m. Windburst pushes Earth walls 1.5 m on tap and up to 3.5 m at full charge, scaling linearly. Metal resists Windburst. The wall has 50 HP, takes direct projectile damage and loses 5 HP per second of sustained movement. A full-health wall breaks after 10 seconds of movement, with pauses excluded. A stripe shows remaining health when damaged. It lasts until destroyed, replaced or you respawn.

Key 2 activates through-cover soul vision for six seconds. White outlines identify allies and red outlines identify opponents. Key 3 applies the current element’s G44NG effect to self and allies. Air increases movement speed, Water restores damage percent, Fire boosts outgoing damage, and Earth adds a temporary damage buffer. Key 4 cycles Air → Fire → Water → Earth. A cycle cancels a held mouse action. A fresh press uses the newly selected element.

Use **F1 → Combat → Enable training ally** and **Injure training ally** to practice healing or regen. **Hit player** exercises incoming damage and the Earth buffer. The moving enemy circles beside the stationary dummy. Adjust its speed under **F1 → Combat → Circling dummy speed**. P resets all enabled dummies.
