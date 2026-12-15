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

### [ ] T32 — Keyboard cluster
**Read:** gui.md §10, §13; input-and-controls.md §1–2.
**Scope:**
- `InputManager.isHeld`, plus readable `keyLabel` names.
- `MovementState.hints` (core and Spidass states), `AbilityModule.hint`, `Fighter.controlHint`.
- `KeyCluster` at the bottom left, and `ui.showControls`.

**Tests:** `keyLabel` names; `controlHint` precedence (module, then state, then default).

**Done when:**
- W sits above S with A and D beside it, and Shift, Ctrl and Space sit below.
- Each cap lights while held, including through the C alternate for slide.
- Captions change with context: Space reads "Double jump" in the air and "Wall jump" on a wall.

### [ ] T33 — Ability tiles and mouse
**Read:** gui.md §11–13.
**Scope:**
- `fighters/spidass/icons.ts` and `AbilityModule.icon`.
- `AbilityTiles` (1–4 hexagons, key caps, cooldown sweep, ready flash, active ring).
- `MouseView` (LMB and RMB held fills, Q/E caps, context captions, cooldowns, dim MMB).
- Remove `AbilityBar`.

**Done when:**
- The bottom right reads like the reference: four hex icons with key caps, then the mouse.
- Clicking or pressing Q/E lights the right button, and the captions follow context (Web shot → Zip while swinging).
- Cooldowns sweep and flash when ready.

⏸ **Checkpoint 2:** the user reviews the full HUD.

### [ ] T34 — GUI review (gate)
User-driven. The user plays and asks for layout or style fixes. Apply them with no new features. Recheck 1280×720 through 2560×1440, and confirm there are no per-frame DOM writes and no layout reads in the frame loop.

**Done when:** the user signs off. Next: phase 1's T15 and T16.
