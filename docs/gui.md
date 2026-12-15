# Game GUI

The in-play HUD. It has two kinds of reference:
- **The original mock-up:** dark glass panels, slanted bars, heavy italic numerals, the chevron clock.
- **The user's keyboard images:** they set the keycap arrangement only. No CPS counter, no pixel font, no Minecraft look.

Where this doc and an image differ, this doc wins.

**Identity.**
- The layout and components are shared by every fighter. Each fighter brings its own colours and decorations through a HUD theme (§3).
- Spidass's theme is web-inspired: thin angular lines, cyan with fine red accents, kept to the corners and edges (§4). It should feel sleek and athletic.
- Never use a spider figure or emblem, droopy "Halloween" webs, webs filling a panel, or anything traced from an existing hero's UI.

## 1. Layout
```
┌────────────────────────────────────────────────────────────────────────────────┐
│▚ web                                                                           │
│ [P1] SPIDASS card               ⟨  6:42  ⟩               TRAINING DUMMY card   │
│                                  TRAINING                      [debug · F2]    │
│                                                                                │
│                                     ┼                                          │
│                                                                                │
│        [W]                                                  SHOOT (mouse) WEB  │
│     [A][S][D]                       0%                                         │
│    [  SPACE  ]        •───⟋━━━━━━━━━━━━━━━━━━━⟍───•        [1] [2] [3] [4]     │
│   [SHIFT][CTRL]                                                        web ▞   │
└────────────────────────────────────────────────────────────────────────────────┘
```
**Regions.** `ui/GameHud.ts` builds them. Each sits `ui.hudMargin` from its edges.

| Region | Holds |
|---|---|
| top left | the local player's card (§6) |
| top centre | the clock (§9), unchanged |
| top right | every opponent's card (§6), then the F2 debug panel under them (§11) |
| centre | the crosshair (§10) |
| bottom left | the keyboard (§12) |
| bottom centre | the local player's damage meter (§7) |
| bottom right | the mouse (§13), with the ability tray (§13) under it; both right-aligned |
| decor layer | the local theme's screen-corner webs, top left and bottom right (§3) |

Who goes where comes from the roster (§5), never from an id. A training dummy is just an opponent.

**Placement and scale.**
- Each region scales from its corner with `transform: scale(var(--hud-scale))`.
- `--hud-scale` = clamp(min(w/1600, h/900) × `ui.hudScale`, 0.6, 1.4). It is written once per resize.
- Nothing overlaps from 1280×720 to 2560×1440, with F1 open or closed.
- While the F1 panel is open, the right-hand and centre regions shift left, as now.

**Pointer events.** The HUD never takes them.

## 2. Theme (`ui/theme.css`)
CSS variables, used by every component:
- **Panels:** a dark glass gradient (`rgba(18,22,38,.82)` → `rgba(8,10,18,.72)`), a 1 px `rgba(255,255,255,.18)` outline, an inner top highlight and a soft drop shadow. Add `backdrop-filter: blur(6px)` where supported.
- **Colours:** `--accent` and `--accent2` come from a combatant's `ui` (§3).
  - The HUD root takes the local player's colours, so the keyboard, mouse, tray, meter and corners use them.
  - Each card sets its own combatant's colours.
  - Glows use `--accent` at 40 %.
- **Numerals:** `Impact, 'Arial Black', sans-serif`, slanted with `skewX(-10deg)`, white, with a 2 px dark outline (text-shadow ring) and a soft accent glow.
- **Key font:** keycaps, captions, tags and status chips use `'Segoe UI', system-ui, sans-serif`, weight 700, upright (not Impact).
- **Shapes:** slanted ends with `clip-path: polygon(…)`. Outlines are a slightly larger clip-path layer behind.
- **Motion:** hit reactions and key presses only. Idle UI is still.
- **Assets:** no web fonts, images or icon fonts. Icons and decor are inline SVG from code.

## 3. Fighter HUD themes
The framework: components have fixed decor slots, and a theme fills them. `ui/` draws the slots without knowing which fighter it is drawing for.
```ts
// fighters/types.ts
interface FighterUi {
  accent: string;           // main colour
  accent2: string;          // fine secondary lines
  portrait: { height: number; distance: number };   // §8
  decor: HudDecor | null;   // null: plain panels
}
interface HudDecor {        // inline SVG markup, strokes only
  corner: string;           // a screen-corner web, drawn for the top-left corner
  edge: string;             // a hairline along a panel's top edge, stretched to its width
  node: string;             // a small decal where lines meet
  portraitFrame: string;    // laid over a card's portrait frame
  meterCap: string;         // the damage meter's right tip; mirrored for the left
}
```
`FighterDefinition.ui` is a `FighterUi`. The dummy's is `DUMMY_UI` in `combat/dummy/`, with `decor: null`.

**Where each slot is drawn.** `ui/decor.ts` is the only code that puts theme SVG into the DOM, once, at construction.

| Slot | Drawn | Whose theme |
|---|---|---|
| `corner` | top-left and bottom-right screen corners, 220 px, behind every panel. The bottom-right one is mirrored both ways. | local player |
| `portraitFrame` | over each card's portrait frame | that card's combatant |
| `edge` + `node` | along the top of each card, overhanging its far end by 12 px, with a node at the end. Also along the ability tray's top. | the card's / the local player's |
| `meterCap` + `node` | at both tips of the damage meter. From each cap a 1 px `--accent2` hairline runs 96 px outward along the bottom, ending in a node. This links the meter to the keyboard and tray. | local player |

**SVG rules.**
- Each slot has a fixed viewBox:
  - `corner` 220×220;
  - `edge` 100×8, with `preserveAspectRatio="none"`;
  - `node` 14×14;
  - `portraitFrame` 100×100, matching the frame, and may overhang it by 8 px;
  - `meterCap` 64×40, with the bar tip at (0, 20).
- `fill="none"`, and `vector-effect="non-scaling-stroke"` so 1 px lines stay 1 px when stretched or scaled.
- Every path has class `a` (stroked `--accent`) or `b` (stroked `--accent2`), coloured by `ui/decor.css`. Fades use `stroke-opacity`.
- No scripts, images or text.
- With `decor: null`, or `ui.showDecor` off, nothing is drawn and the panels look as they do now.

## 4. Spidass's theme (`fighters/spidass/hud.ts`)
- **Colours:** accent `#2bf0d0`, accent2 `#ff3b5c`.
- **Lines:** all 1 px and sparse. Webs are angular: straight segments between strands, never curves.

The drawings, in each slot's viewBox:
- **`corner`:**
  - Five strands from (0, 0), at 0°, 20°, 45°, 70° and 90°, each 220 px long, at stroke-opacity 0.5.
  - Three rings join neighbouring strands with straight segments, at 48, 104 and 168 px from the corner. Each segment's midpoint is pulled 6 % toward the corner.
  - The rings' opacity is 0.7, 0.45 and 0.22, from the inside out.
  - The 45° strand and the middle ring are red (`b`).
  - A CSS radial mask fades the whole piece out by its far edge.
- **`node`:** an X of two 14 px strands, with a 4 px diamond ring at the centre. One diagonal is red.
- **`edge`:**
  - One hairline at opacity 0.6.
  - At each end, a 6 px strand angles down and outward, like an anchor.
  - A red 18 px line runs 2 px under the right third.
- **`portraitFrame`:** small corner webs at the frame's top-left and bottom-right. Each has 3 strands (0°, 45°, 90°, 26 px) and 2 rings (10 and 20 px). The 45° strand is red.
- **`meterCap`:**
  - From the tip (0, 20), four strands go to (64, 2), (60, 13), (56, 28) and (40, 37). These are today's strand flourish.
  - Two angular rings cross the strands at 35 % and 70 % of their length. The outer ring is red.

## 5. Roster (`core/roster.ts`)
Who is in the match, and which one this browser controls. The HUD reads only this.
```ts
interface RosterEntry {
  readonly id: string;               // the combatant id that combat:hit and combat:reset name
  readonly name: string;
  readonly local: boolean;           // controlled from this browser
  readonly tag: string;              // the card's chip: 'P1', 'TRAINING'
  readonly ui: FighterUi;
  readonly portrait: string | null;  // data URL from §8
  percent(): number;
  status(out: string[]): void;       // clears out, then adds up to 3 short tags
}
class Roster {
  add(entry: RosterEntry): void;
  readonly local: RosterEntry;                    // throws if there is none
  readonly opponents: readonly RosterEntry[];     // everyone else, in order added
}
```
- `Game` adds the fighter (local, tag `P1`) and the dummy (not local, tag `TRAINING`).
- `GameHud` takes the roster instead of today's `player` and `opponents` options.

## 6. Fighter cards (top left, top right)
One component, `FighterCard`, with a side:
```
top left: the local player                         top right: opponents, mirrored
 ⬡ portrait  [P1] SPIDASS                       TRAINING DUMMY [TRAINING]  portrait ⬡
             ╲███████████░░░░░░░░░░░░╱                ╲░░░░░░░░░░░░███████████╱
              ▁▁▁▁▁▁▁▁▁▁▁▁▁▁▁▁▁▁▁▁  0%             32%  ▁▁▁▁▁▁▁▁▁▁▁▁▁▁▁▁▁▁▁▁
             [TETHERED]                                         [STUNNED] [WEBBED]
```
- **Left side:** today's card: a 96 px portrait, the name, a 320×22 bar, the underline and a 44 px percent.
- **Right side:** the same card mirrored. The portrait goes on the right, the text is right-aligned, the bar fills right to left and its slants flip.
- **Tag chip:** the roster `tag`, in a small chip before the name. The local card's chip is filled with its accent; opponents' chips are outlined. The chip, the local theme's portrait frame and the top edge are what mark the player.
- **Bar:** the lap meter (§7).
- **Status chips:** up to 3 under the bar, from `status(out)`, polled at the HUD rate and rewritten only when the list changes. Each is in the 11 px key font, on glass, with an accent outline.
  - Spidass's come from its modules' `statusTag?()`, in module order: TETHERED (an enemy is webbed; swinging has no chip), ON WALL, DRONE (deployed).
  - The dummy's come from `TrainingDummy.statusTags(out)`: STUNNED (in hitstun), WEBBED (held on a line), REELED (being yanked in).
- **Stack:** the top-right region holds every opponent. The first card is large and any others are compact. Only the dummy exists: don't add fake opponents.

## 7. Damage meter (bottom centre) and laps
`PlayerMeter` is today's `PlayerCard`, renamed: the local player's 72 px percent over the 520×32 slanted bar, with the theme's caps and hairlines (§3). The name label goes, because the top-left card shows it.

**No maximum.** The bar fills once every `ui.meterLap` percent (default 100), then starts again:
- `meterLaps(percent, lap)` → `{ laps, fill }`. `laps` is the number of whole laps completed; `fill` is how far into the current one, 0..1. It's pure and tested: 0, 99, 100, 250, a negative, and the exact lap edge.
- **Completed laps:** the track under the fill shows full, in `percentColor(laps × lap)` at 60 % brightness.
- **Current lap:** the fill as today, accent fading to `percentColor(percent)`.
- **Lap count:** once a lap is complete, a small "×2", "×3"… chip sits at the bar's left tip.
- **Number:** the percent has no cap either; past 999 it just gets wider.

The same meter drives the cards' bars (`DangerMeter`, extended). `dangerFill` and `ui.dangerPercentFull` go.

## 8. Card reactions and portraits
**`combat:hit` on that combatant:**
- The number pops (scale 1.35 → 1 over 0.15 s) and shakes, and the card flashes.
- The bar grows at once. The new segment flashes white and fades to the bar colour over 0.5 s. If the hit crosses into a new lap, the whole bar flashes instead.

**`combat:reset`:** the bar sweeps back to empty over 0.3 s, and the number is set with a small flash.

**DOM writes:** only on these events, plus the 10 Hz value check when something changed. Cards show whole percents ("0%"); popups keep one decimal.

**Portraits (`ui/portrait.ts`)** are rendered once at startup, not live:
1. Clone the presenter's `root` in its idle pose (and the dummy's).
2. Put the clone in a tiny scene with a key light, an accent-coloured rim light and a transparent background.
3. Frame the head and shoulders with a perspective camera, using `ui.portrait = { height, distance }` (metres).
4. Render to a 256×256 target, copy it to a canvas and take a data URL.
5. Dispose of the clone, the target and the lights.

If rendering fails, the frame shows the name's first letter in the accent colour.

## 9. Clock (top centre)
Unchanged from T31:
- the chevron bracket;
- m:ss in 40 px numerals with a "TRAINING" caption;
- counts up in sim time since the last dummy reset;
- `setTime(seconds)` for later countdowns;
- `ui.showClock`.

It restarts on `combat:reset` of any opponent.

## 10. Crosshair (centre)
Unchanged from T29: four tapered ticks, a centre ring and a dark outer ring.
- The ticks use `--accent`.
- On target (`aim.target`), they spread by 4 px and turn orange.
- DOM writes are class toggles only.

## 11. Debug panel (top right, F2)
- **Position:** the existing glass panel, in the top-right region under the opponent cards.
- **Unchanged:** its contents, update rate and F2 toggle.
- **Separate:** it is debug UI. It never takes the local theme's decor.

## 12. Keyboard (bottom left)
The user's second image, exactly: W above S, with A and D beside S. A wide Space bar sits under them, and Shift and Ctrl sit side by side under that. It shows live input; it is not a diagram.
```
             ┌────┐
             │ W  │
       ┌────┐┌────┐┌────┐
       │ A  ││ S  ││ D  │
       └────┘└────┘└────┘
    ┌──────────────────────┐
    │        SPACE         │
    └──────────────────────┘
   ┌───────────┐┌───────────┐
   │   SHIFT   ││   CTRL    │
   │Sprint/Roll││   Slide   │
   └───────────┘└───────────┘
```
- **Not:** a horizontal row of letters, a text list or a panel behind the keys.
- **Sizes at 1×:**
  - W, A, S, D: 44×44, 6 px apart. The A–D row is 144 px wide.
  - Space: 184×34.
  - Shift and Ctrl: 96×58 each, 6 px apart.
  - Every row is centred on S's column.
- **Cap:**
  - Radius 7 px, background `rgba(20,28,48,.78)`, 1.5 px border `rgba(150,170,210,.35)`.
  - A faint accent underglow: `inset 0 -2px 0`, accent at 35 %.
  - The label is centred, in the key font: 17 px for letters, 14 px for SHIFT, CTRL and SPACE.
- **Caption (Shift and Ctrl only):** a second line, 12 px, `#a8b3cf`, weight 500. By default "Sprint / Roll" and "Slide".
- **Held:**
  - The border and label turn accent.
  - An outer glow: `0 0 10px`, accent at 55 %.
  - The background is tinted with accent at 22 %.
  - The cap sinks 1 px.
  - Transition: 50 ms on, 140 ms off.
  - Any number of keys can be lit at once.
- **Input:**
  - Each cap is an action. It's lit while `InputManager.isHeld(action)` is true, for any bound code, so C lights Ctrl.
  - Read it once per render frame, and toggle the class only when the value flips.
  - The label is `keyLabel` of the action's first bound code, so rebinding changes it.
- **Actions:** W `move.forward`, A `move.left`, S `move.back`, D `move.right`, Space `jump`, Shift `sprintDodge`, Ctrl `slide`.
- **Context captions:**
  - Source: `Fighter.controlHint(action)`, for `sprintDodge` and `slide`. The first module whose `hint?(action)` returns text wins. Otherwise the movement state's `hints?.[action]`. Otherwise the default.
  - Polled at the HUD rate and written on change.
  - Core: in the air Shift reads "Air roll"; while sliding Shift reads "Roll".
  - Spidass: on a wall Ctrl reads "Drop"; while flying the drone Ctrl reads "Sink".
- **Toggle:** `ui.showControls`, which also covers the mouse.

## 13. Bottom right: mouse and ability tray
Two separate groups, right-aligned: the mouse on top, the tray under it.
```
               SHOOT  ╭───┬───╮  WEB
                 [Q]  │ L │ R │  [E]
                      │  ▮  │
                      ╰─────╯
   ┌──────────────────────────────────────┐
   │ ¹▣      ²▣      ³▣      ⁴▣            │   ← the tray
   │  ZAP    BLAST   DRONE   BOMB          │
   └──────────────────────────────────────┘
```
**Ability tray.** Today's ability bar, kept in the same place with the same look:
- square slots, the `#39426a → #1b2038` gradient, a 3 px ink border and an offset shadow;
- the conic cooldown sweep;
- the accent outline while `active`.

It changes in these ways:
- **Slots:** only d1–d4. LMB and RMB move to the mouse.
- **Size:** slots grow to 64 px.
- **Icon:** the ability's icon (§14) fills the middle at 32 px, white with an accent stroke.
- **Key:** a mini keycap (the keyboard's cap style, 20×20) sits over the slot's top-left corner.
- **Name:** the slot's `status().label`, 11 px, under the slot.
- **Ready flash:** a bright outline pulse when the cooldown reaches 0.
- **The tray itself:** faint glass at half opacity, a 1 px line, and the local theme's `edge` along its top.

**Mouse.** An SVG about 84×124, in the keycap style: a rounded body split into left and right buttons, with the wheel (MMB) between them.
- **Held:** each button lights like a held keycap while its action is held:
  - LMB `ability.primary` (Mouse0, Q);
  - RMB `ability.secondary` (Mouse2, E);
  - the wheel `ability.tertiary` (Mouse1).
- **Captions:** they sit outside the mouse, LMB's on the left and RMB's on the right.
  - The text is the slot's `status().label`, which follows context: Shoot, Zip, Kick, Web…
  - Each caption has a mini keycap of its alternate key from the bindings (Q, E).
  - A caption dims while its slot cools down.
- **MMB:** it has no ability, so it's drawn dim with no caption, but it still lights while pressed.

`AbilityBar` and `BAR_SLOTS` go. They are replaced by `AbilityTray` and `MouseView`.

## 14. Icons (`fighters/spidass/icons.ts`)
Original, simple, stroke-based SVG in a 24×24 viewBox:
- electric web: a forked lightning bolt;
- concussive 360: a ring with outward chevrons;
- spider drone: a round bot with short legs;
- web bomb: a round bomb with a strand fuse.

They're exposed through `AbilityModule.icon`. The shooter and the swing need none, because they're on the mouse.

## 15. Interfaces this adds
```ts
// fighters/types.ts
interface FighterUi { … }  interface HudDecor { … }            // §3
FighterDefinition.ui: FighterUi
type HintAction = 'sprintDodge' | 'slide';
AbilityModule.icon?: string                                    // inline SVG markup
AbilityModule.hint?(action: HintAction): string | null         // overrides while the module changes a key's job
AbilityModule.statusTag?(): string | null                      // a card status chip while something lasts
// movement
MovementState.hints?: Partial<Record<HintAction, string>>
// fighter
Fighter.controlHint(action: HintAction): string
Fighter.abilityIcon(slot: AbilitySlot): string | null
Fighter.statusTags(out: string[]): void
// combat
TrainingDummy.statusTags(out: string[]): void
// input
InputManager.isHeld(action: ActionId): boolean                 // render-side read of the held state
// core
RosterEntry, Roster                                            // §5
```
`keyLabel` gains readable names: ShiftLeft/Right → Shift, ControlLeft/Right → Ctrl, AltLeft/Right → Alt, Space → Space.

## 16. `ui` section (common)
| Key | Unit | Default | Range |
|---|---|---|---|
| hudScale | × | 1 | 0.6–1.6 |
| hudMargin | px | 24 | 0–80 |
| meterLap | % | 100 | 50–300 |
| showClock | bool | true | |
| showControls | bool | true | |
| showDecor | bool | true | |

`meterLap` replaces `dangerPercentFull`. `combat.showDamagePopups` stays where it is.

## 17. Rules
- **DOM writes** happen only on change: events, class toggles when a state flips, and the 10 Hz poll. No per-frame style writes, and no layout reads (`getBoundingClientRect`) in the frame loop.
- **Data sources:** components take plain sources (the roster, functions, objects).
  - `ui/` never imports a fighter folder and never branches on a fighter or combatant id.
  - Spidass's text, icons and decor come from its modules and definition.
- **Files:** one component per file, ≤ 300 lines.
  - TypeScript: `GameHud` (regions), `FighterCard`, `OpponentStack`, `PlayerMeter`, `DangerMeter`, `ClockView`, `Crosshair`, `KeyboardView`, `MouseView`, `AbilityTray`, `decor.ts`, `portrait.ts`.
  - CSS: `theme.css`, `decor.css`, and one file per component.
- **Out of scope:** pause menus, a character select, settings screens.
