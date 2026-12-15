# Game GUI

The in-play HUD. It is modelled on the user's reference image: dark glass panels, slanted bars, heavy italic numerals and a sunset scene behind. It stays original to Copyrite Strike:
- Spidass's palette (charcoal, teal `#2bf0d0`, off-white);
- tether-strand flourishes;
- no spider emblems, no red web corners, nothing from an existing hero's UI.

## 1. Layout
```
┌────────────────────────────────────────────────────────────────────────┐
│ [opponent card]               ⟨  6:42  ⟩                 [debug · F2]  │
│  dummy, large                  TRAINING                                │
│                                                                        │
│                                  ┼                                     │
│                                                                        │
│ [keyboard cluster]          [player card 0%]     [1][2][3][4]  [mouse] │
└────────────────────────────────────────────────────────────────────────┘
```
**Regions.** `ui/GameHud.ts` builds seven: top-left opponents, top-centre clock, top-right debug panel, centre crosshair, bottom-left keys, bottom-centre player card, bottom-right abilities and mouse.

**Placement and scale.**
- Each region sits `ui.hudMargin` from its corner and scales from that corner with `transform: scale(var(--hud-scale))`.
- `--hud-scale` = clamp(min(w/1600, h/900) × `ui.hudScale`, 0.6, 1.4). It is written once per resize.
- Nothing overlaps from 1280×720 to 2560×1440.
- While the F1 panel is open, the right-hand regions shift left by its width.

**Pointer events.** The HUD never takes them.

## 2. Theme (`ui/theme.css`)
CSS variables, used by every component:
- **Panels:** a dark glass gradient (`rgba(18,22,38,.82)` → `rgba(8,10,18,.72)`), a 1 px `rgba(255,255,255,.18)` outline, an inner top highlight and a soft drop shadow. Add `backdrop-filter: blur(6px)` where supported.
- **Accent per card** (`--accent`): it comes from the fighter definition (Spidass teal) or the dummy (orange `#ff8c2a`). Glows use the accent at 40 %.
- **Numerals:** `Impact, 'Arial Black', sans-serif`, slanted with `skewX(-10deg)`, white, with a 2 px dark outline (text-shadow ring) and a soft accent glow.
- **Shapes:** slanted ends with `clip-path: polygon(…)`. Outlines are a slightly larger clip-path layer behind.
- **Motion:** hit reactions only, using the Web Animations API. Idle UI is still.
- **Assets:** no web fonts, images or icon fonts. Icons are inline SVG from code.

## 3. Opponent card (top left)
The reference's top-right card, moved to the top left as requested.
```
 ⬡ portrait   TRAINING DUMMY
              ╲████████████████████░░░░░░░░░░░░╱     ← danger bar
               ╲▁▁▁▁▁▁▁▁▁▁▁▁▁▁▁▁▁▁▁▁▁▁▁▁▁▁▁▁╱  32%  ← accent underline, percent
```
- **Portrait:** a 96 px slanted frame holding the portrait snapshot (§6), with an accent glow.
- **Name:** italic heavy caps above the bar.
- **Danger bar:**
  - 320 × 22 px, both ends cut at 30°.
  - Fill = `dangerFill(percent)` = min(1, percent / `ui.dangerPercentFull`). It's empty at 0 % and full at the danger point.
  - Coloured with a left-to-right gradient that ends in `percentColor(percent)`.
  - A thin static accent underline sits beneath it.
- **Percent:** 44 px numerals at the bar's right end, coloured by `percentColor`.
- **Stack:** the region holds every opponent card in order. The first is `large`; any others are `compact` (name, thin bar and percent at 60 % size) underneath. Only the dummy exists now: don't add fake opponents.

## 4. Player card (bottom centre)
```
                         0%                       ← 72 px numerals, percentColor
   ⟋⟋ SPIDASS ━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━ ⟍⟍     ← slanted danger bar, 520 × 32 px
```
- **Percent:** centred above the bar, overlapping its top edge.
- **Name:** 16 px at the bar's left end.
- **Strand flourishes:** at both ends, 3–4 thin taut accent lines (SVG) fan out from the bar tip like tether lines. They are not a spider-web grid.
- **Source:** the card shows `Fighter.percent`, which stays 0 until players can be hit.

## 5. Card behaviour (both)
- **`combat:hit` on that combatant:**
  - The number pops (scale 1.35 → 1 over 0.15 s) and shakes, and the card flashes.
  - The bar grows at once. The **new segment** flashes white and fades to the bar colour over 0.5 s.
- **`combat:reset`:** the bar sweeps back to empty over 0.3 s, and the number is set with a small flash.
- **DOM writes:** only on these events, plus the existing 10 Hz value check when something changed.
- **Pure helpers:** `percentColor`, `percentDigits` and `dangerFill`, with tests. Cards show whole percents ("0%"); popups keep one decimal.

## 6. Portraits (`ui/portrait.ts`, render side)
Each portrait is rendered once at startup, not live:
1. Clone the presenter's `root` in its idle pose (and the dummy's).
2. Put the clone in a tiny scene with a key light, an accent-coloured rim light and a transparent background.
3. Frame the head and shoulders with a perspective camera.
4. Render to a 256×256 render target with the main renderer, copy it to a canvas, and take a data URL.
5. Dispose of the clone, the render target and the lights.

Framing comes from `FighterDefinition.ui.portrait = { height, distance }`: the head height above the feet and the camera distance, in metres. The dummy's framing lives in `combat/dummy/`. If rendering fails, the frame shows the name's first letter in the accent colour.

## 7. Clock (top centre)
- **Frame:** the reference's chevron bracket, a thin light line that bends down into a dark slanted panel.
- **Time:** m:ss ("6:42") in 40 px numerals, with a small "TRAINING" caption under it.
- **Training mode:** counts up in sim time since the dummy was last reset (P), so it stops while the sim is paused. It writes once per displayed second.
- **Later:** a match would count down through the same `setTime(seconds)`.
- **Toggle:** `ui.showClock`.

## 8. Crosshair (centre)
- **Shape:** the reference's reticle: four tapered teal ticks from 10 to 26 px out, a small centre ring and a faint dark outer ring, with a dark 1 px outline for contrast.
- **On target** (`aim.target`): the ticks spread out by 4 px and turn orange, with a short ease.
- **DOM writes:** class toggles only.

## 9. Debug panel (top right, F2)
- **Contents:** the existing F2 readout and speed graph move into one glass panel at the top right, styled like the reference's debug panel: a header "DEBUG · F2", then the readout lines (monospace, tabular numbers), then the speed graph full-width at the bottom.
- **Unchanged:** the content, the update rate and the F2 toggle.
- **Placement:** it slides left with the F1 panel.

## 10. Keyboard cluster (bottom left)
Live keystrokes for movement, laid out like a keyboard:
```
              ┌───┐
              │ W │
        ┌───┐ ┌───┐ ┌───┐
        │ A │ │ S │ │ D │   MOVE
        └───┘ └───┘ └───┘
  ┌──────────┐
  │  SHIFT   │   SPRINT · ROLL
  └──────────┘
  ┌───────┐ ┌──────────────────┐
  │ CTRL  │ │      SPACE       │
  └───────┘ └──────────────────┘
    SLIDE          JUMP
```
- **Caps:**
  - 44 px square, scaled for Shift (1.9×), Ctrl (1.4×) and Space (4×). Dark glass with a light outline.
  - The text is `keyLabel` of the action's first bound code, so rebinding updates it.
- **Held:**
  - The cap fills with the accent, glows and sinks 2 px, and eases back over 80 ms on release.
  - Read `InputManager.isHeld(action)` once per render frame, and toggle a class only when the value changes.
- **Actions:** `move.forward`, `move.left`, `move.back`, `move.right`, `sprintDodge`, `slide`, `jump`.
- **Captions:** one per group (MOVE, Shift, Ctrl, Space), saying what the key does right now.
  - Source: `Fighter.controlHint(action)`. The first module whose `hint?(action)` returns text wins (e.g. drone flight gives Space "RISE", Ctrl "SINK"). Otherwise the current movement state's `hints?.[action]`. Otherwise the default: Move, Sprint · Roll, Slide, Jump.
  - Polled at the HUD rate and written on change.
- **Core state hints:**
  - ground: Jump / Sprint · Roll / Slide
  - air: Double jump / Air roll
  - slide: Slide jump / Roll
  - roll: Jump
- **Spidass state hints:** wall crawl gives Space "Wall jump" and Ctrl "Drop"; zip gives Space "Slingshot".
- **Toggle:** `ui.showControls`, which also covers the mouse.

## 11. Abilities and mouse (bottom right)
```
   ⬡      ⬡      ⬡      ⬡                ╭─────┬─────╮
  (1)    (2)    (3)    (4)    WEB SHOT   │  Q  │  E  │   WEB SWING
                                          │     ┃     │
                                          ╰───────────╯
```
- **Ability tiles (1–4)**, styled like the reference's icons:
  - A 64 px flat-top hexagon in dark glass, with an accent outline and glow.
  - The ability's icon in the middle: inline SVG from `AbilityModule.icon`, white with an accent stroke.
  - A key cap under it, from `keyLabel`.
  - Cooldown: a dark conic sweep inside the hexagon, then a bright outline flash when it's ready.
  - `active`: a pulsing accent ring.
- **Mouse**, to the right of the tiles: an SVG mouse about 90 × 130 px, with a rounded body split into left and right buttons and a scroll wheel between them.
  - A button fills with the accent while its action is held by any bound code, so Q and E light it too.
  - It shows a cooldown sweep from the slot's status.
  - Each button's caption sits outside the mouse on its own side, from `status().label`. It changes with context: Web shot, Zip, Drop kick, Web swing, Web enemy…
  - Each button carries a small cap for its alternate key from the bindings (Q, E).
  - MMB (tertiary) is drawn dim: it's reserved.
- **Removed:** the old `AbilityBar`.

## 12. Icons (`fighters/spidass/icons.ts`)
Original, simple, stroke-based SVG in a 24×24 viewBox:
- electric web: a forked lightning bolt;
- concussive 360: a ring with outward chevrons;
- spider drone: a round bot with short legs;
- web bomb: a round bomb with a strand fuse.

They're exposed through `AbilityModule.icon`. The shooter and the swing need none, because they're on the mouse.

## 13. Interfaces this adds
```ts
type HintAction = 'move' | 'jump' | 'sprintDodge' | 'slide';
FighterDefinition.ui: { accent: string; portrait: { height: number; distance: number } }
AbilityModule.icon?: string                                  // inline SVG markup
AbilityModule.hint?(action: HintAction): string | null       // overrides while the module changes a key's job
MovementState.hints?: Partial<Record<HintAction, string>>
Fighter.controlHint(action: HintAction): string
Fighter.abilityIcon(slot: AbilitySlot): string | null
InputManager.isHeld(action: ActionId): boolean               // render-side read of the held state
```
`keyLabel` gains readable names: ShiftLeft/Right → Shift, ControlLeft/Right → Ctrl, AltLeft/Right → Alt, Space → Space.

## 14. `ui` section (common)
| Key | Unit | Default | Range |
|---|---|---|---|
| hudScale | × | 1 | 0.6–1.6 |
| hudMargin | px | 24 | 0–80 |
| dangerPercentFull | % | 150 | 50–300 |
| showClock | bool | true | |
| showControls | bool | true | |

`combat.showDamagePopups` stays where it is. Popups take the theme's numerals.

## 15. Rules
- **DOM writes** happen only on change: events, class toggles when a state flips, and the 10 Hz poll. No per-frame style writes, and no layout reads (`getBoundingClientRect`) in the frame loop.
- **Data sources:** components take plain sources (functions or objects). `ui/` never imports a fighter folder or branches on a fighter id. Spidass's text and icons come from its modules and definition.
- **Files:** one component per file, ≤ 300 lines:
  - TypeScript: `GameHud` (regions), `OpponentStack`, `FighterCard`, `PlayerCard`, `ClockView`, `Crosshair`, `KeyCluster`, `MouseView`, `AbilityTiles`, `portrait.ts`.
  - CSS: `theme.css`, plus one CSS file per component.
- **Out of scope:** pause menus, a character select, settings screens.
