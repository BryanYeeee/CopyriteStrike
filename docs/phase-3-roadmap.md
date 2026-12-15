# Phase 3 roadmap: game GUI

**How to run it:**
- Work from the first unchecked task, in order, and stop at the next ⏸ (the user reviews there).
- Tick a box when its *Done when* holds. Add one line under a task only if something deviates from the docs.

**Visual checks:** check every visible change in the browser at 1920×1080 and 1280×720. Take screenshots with the HUD over the avenue at sunset, and include them in the checkpoint report.

**Relation to phase 1:** phase 1's T15–T16 (atmosphere, performance) come after this phase.

---

### [x] T29 — HUD frame, theme, crosshair, debug panel
**Read:** gui.md §1–2, §8–9, §13–15.
**Scope:**
- `ui/theme.css`, the seven regions with `--hud-scale` and `hudMargin`, the shift while F1 is open, and the `ui` section.
- The new crosshair.
- The F2 readout and speed graph moved into the top-right debug panel. The old `hud-column` goes.
- The existing cards and ability bar keep working, parked in their new regions, until T30 and T33 replace them.

**Done when:**
- The regions sit in their corners at both sizes, and the hudScale slider rescales everything live.
- F1 and F2 behave as before, and pointer lock still works through the HUD.

_With F1 open, the top and bottom centre also shift left by half its width, and below 2300 px the ability bar sits above the player card, so nothing overlaps._

### [x] T30 — Fighter cards and portraits
**Read:** gui.md §3–6, §13.
**Scope:**
- `FighterDefinition.ui` (Spidass: accent teal, portrait framing) and the dummy's framing.
- `ui/portrait.ts`; `OpponentStack` with the dummy's large card at the top left; `PlayerCard` at the bottom centre with strand flourishes.
- Hit and reset reactions; `dangerFill`.

**Tests:** `dangerFill` (0, the danger point, clamping, negatives).

**Done when:**
- Hitting the dummy fills its top-left bar with a white new-damage flash, and the number pops.
- P sweeps the bar back.
- Both portraits render (a real snapshot, not the fallback).
- No per-frame DOM writes.

### [x] T31 — Training clock
**Read:** gui.md §7.
**Scope:** `ClockView` in the chevron frame, counting up in sim time since the last dummy reset; `ui.showClock`.

**Done when:**
- It ticks once a second, freezes while paused, and restarts on P.
- It matches the reference's bracket shape.

_The time reads m:ss ("6:42"), as in the reference and §1's sketch, not a padded mm:ss._

⏸ **Checkpoint 1:** the user reviews the cards, clock, crosshair and debug panel.

_After checkpoint 1 the user sent a redesign brief:_
- _the player goes top left and opponents top right;_
- _the keyboard follows their image;_
- _the damage meter has no maximum;_
- _each fighter gets its own HUD decor, with webs for Spidass._

_gui.md was rewritten to match. T32–T36 replace the earlier T32–T34. Where the brief and gui.md differ, gui.md wins._

### [x] T32 — Roster, mirrored cards, lap meter
**Read:** gui.md §1, §5–8, §11, §15–16.
**Scope:**
- `core/roster.ts`. `Game` builds the roster, and `GameHud` takes it instead of `player`/`opponents`.
- The local player's card at the top left. Opponents' cards at the top right, as the mirrored `FighterCard`, with the debug panel under them.
- Tag chips.
- Status chips: `Fighter.statusTags` from Spidass's modules' `statusTag`, and `TrainingDummy.statusTags`.
- `meterLaps` and `ui.meterLap`, replacing `dangerFill` and `dangerPercentFull`. The lap underlay, the lap chip, and the whole-bar flash on a lap crossing.
- `PlayerCard` becomes `PlayerMeter`, without the name.

**Tests:** `meterLaps`; `Roster` (the local entry, opponents in order, throws with no local entry).

**Done when:**
- Spidass's card is at the top left with a filled P1 chip.
- The dummy's card is at the top right, mirrored, with the debug panel under it.
- Hitting the dummy past 100 % starts a second lap with a ×2 chip, and P sweeps it back to 0.
- Webbing the dummy shows WEBBED and hitting it shows STUNNED; tethering shows TETHERED on Spidass's card.
- Nothing in `ui/` names the dummy or Spidass.

_Below 850 px of window height with F1 open, the speed graph is squashed to 30 px so the debug panel clears the crosshair._

### [x] T33 — HUD themes and Spidass's web decor
**Read:** gui.md §2–4, §16–17.
**Scope:**
- `FighterUi` and `HudDecor` (`accent2`, `decor`). `DUMMY_UI` gets `decor: null`.
- `ui/decor.ts` and `decor.css`.
- `fighters/spidass/hud.ts` with the five drawings.
- Placing the screen corners, portrait frames, card edges and nodes, and the meter caps with their hairlines. The tray's edge waits for T35.
- `ui.showDecor`.
- `PlayerCard`'s `STRANDS` constant goes: it becomes Spidass's `meterCap`.

**Done when:**
- Thin, faded webs sit in the top-left and bottom-right corners, and the centre of the screen is clear.
- Spidass's card has the web portrait frame and top edge; the dummy's card is plain.
- Setting Spidass's `decor` to null gives a clean, plain HUD with no errors. Check it, then revert.
- `showDecor` turns all decor on and off live.

⏸ **Checkpoint 2:** the user reviews the card placement and the decor.

### [x] T34 — Keyboard
**Read:** gui.md §12, §15; input-and-controls.md §1–2.
**Scope:**
- `InputManager.isHeld`, plus readable `keyLabel` names.
- `HintAction`: `MovementState.hints` (core and Spidass states), `AbilityModule.hint`, `Fighter.controlHint`.
- `KeyboardView` at the bottom left, and `ui.showControls`.

**Tests:** `keyLabel` names; `controlHint` precedence (module, then state, then default).

**Done when:**
- The shape matches gui.md §12: W above S, A and D beside it, Space wide under them, Shift and Ctrl side by side under Space.
- Holding W and A lights both at once. Space, Shift and Ctrl light while held, and each fades back on release.
- Shift reads "Air roll" in the air, and Ctrl reads "Drop" on a wall.

### [x] T35 — Mouse and ability tray
**Read:** gui.md §13–15.
**Scope:**
- `fighters/spidass/icons.ts`, `AbilityModule.icon` and `Fighter.abilityIcon`.
- `AbilityTray`: d1–d4 with icons, keycap badges, names, the sweep, the ready flash, the active outline and the tray's edge decor.
- `MouseView`.
- Remove `AbilityBar` and `BAR_SLOTS`.

**Done when:**
- The tray keeps today's look, now with icons and key badges.
- Clicking, or pressing Q or E, lights the right mouse button, and MMB lights while pressed.
- The captions follow context: Shoot becomes Zip while swinging.
- Nothing overlaps at 1280×720, with F1 open or closed.

_The fire button's caption changes through `AbilityModule.slotLabel` (gui.md §15): the web line renames LMB to Zip or Kick while it takes that button._

⏸ **Checkpoint 3:** the user reviews the full HUD.

### [ ] T36 — GUI review (gate)
_From the checkpoint 3 review: the whole HUD was restyled as red and blue comic panels with larger webs (gui.md §2–4)._

User-driven. The user plays and asks for layout or style fixes. Apply them with no new features. Recheck 1280×720 through 2560×1440, and confirm there are no per-frame DOM writes and no layout reads in the frame loop.

**Done when:** the user signs off. Next: phase 4 (`phase-4-roadmap.md`), then phase 1's T15 and T16.
