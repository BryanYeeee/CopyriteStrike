# Game GUI

The in-play HUD. It has two kinds of reference:
- **The original mock-up:** slanted bars, heavy italic numerals, the chevron clock. Its layout still holds; its dark glass look does not.
- **The user's keyboard images:** they set the keycap arrangement only. No CPS counter, no pixel font, no Minecraft look.

Where this doc and an image differ, this doc wins.

**Identity** (the user's restyle after checkpoint 3).
- A comic book page: flat blocks of colour, heavy ink outlines, hard offset shadows, halftone dots. No glass, blur, glow or soft gradients.
- The layout and components are shared by every fighter. Each fighter brings two colours and its decorations through a HUD theme (§3).
- Spidass is red and blue with white webs, big and plentiful: screen corners, panels, keys, the meter's ends (§4).
- Never use a spider figure or emblem, droopy "Halloween" webs, or anything traced from an existing hero's logo or UI.

## Start and character select
The character-select screen appears at startup and after Start Game on the title screen. During a match, Esc shows Resume, Exit to Start Screen and Fullscreen Lock. Its compact horizontal cards pair each fighter's rendered portrait with their name and HUD colours. Choosing the current fighter and pressing Play locks the pointer; choosing another fighter and confirming saves the choice and switches in place. The new fighter keeps the player's current position and facing, while movement state, the dummy and active projectiles reset; the arena stays loaded. The F1 picker uses the same saved selection.

Tab swings the camera around to a close front view of the live fighter. A separate render pass keeps the fighter and held props sharp against a blurred arena. The roster replaces the HUD on the right, or below the fighter in portrait orientation. A check marks the current fighter and yellow highlights the selection. Click a portrait or press Enter to switch and return to play. Tab cancels the switch and Esc opens the pause menu.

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
- **Colours:** `--accent` and `--accent2` come from a combatant's `ui` (§3). `--ink` is the near-black outline, `--web` the white of web lines.
  - The HUD root takes the local player's colours, so the keyboard, mouse, tray, meter and corners use them.
  - Each card sets its own combatant's colours.
- **Panels:** `--surface`, a muted gradient of `--accent2` sunk into ink (never bright blue over a large area), with `--halftone` dots, a 3–4 px ink rim and a hard offset ink shadow.
- **Type:** `Impact, 'Arial Narrow', 'Arial Black', sans-serif` everywhere, slanted, white, with a 2 px ink outline. Numerals use `skewX(-10deg)`.
- **Shapes:** slanted ends with `clip-path: polygon(…)`. Outlines are a slightly larger clip-path layer behind.
- **Motion:** hit reactions and key presses only. Idle UI is still.
- **Assets:** no web fonts, images or icon fonts. Icons, halftone and decor are CSS and inline SVG from code.

## 3. Fighter HUD themes
The framework: components have fixed decor slots, and a theme fills them. `ui/` draws the slots without knowing which fighter it is drawing for.
```ts
// fighters/types.ts
interface FighterUi {
  accent: string;           // main colour
  accent2: string;          // second colour
  portrait: { height: number; distance: number };   // §8
  decor: HudDecor | null;   // null: plain panels
}
interface HudDecor {        // inline SVG markup, strokes only
  corner: string;           // a screen-corner web, drawn for the top-left corner
  edge: string;             // a strip along a panel's top edge, stretched to its width
  node: string;             // a small decal where lines meet
  panel: string;            // a web for the corner of a panel or key
  portraitFrame: string;    // laid over a card's portrait frame
  meterCap: string;         // the damage meter's right tip; mirrored for the left
}
```
`FighterDefinition.ui` is a `FighterUi`. The dummy's is `DUMMY_UI` in `combat/dummy/`, with `decor: null`.

**Where each slot is drawn.** `ui/decor.ts` is the only code that puts theme SVG into the DOM, once, at construction.

| Slot | Drawn | Whose theme |
|---|---|---|
| `corner` | all four screen corners, behind every panel, mirrored to fit: 264 px at the top left and bottom right, 187 px at the other two. | local player |
| `panel` | in the card plate, the meter bar, the tray, the mouse body, Space, Shift and Ctrl, and hung off both sides of the clock (not with F1 open). | the card's / the local player's |
| `portraitFrame` | over each card's portrait frame | that card's combatant |
| `edge` + `node` | along the top of each card and of the ability tray, overhanging the far end, with a node at the end. | the card's / the local player's |
| `meterCap` + `node` | at both tips of the damage meter, 70×44. From each a white line runs outward along the bottom, ending in a node. With F1 open the lines hide. | local player |

**SVG rules.**
- Each slot has a fixed viewBox:
  - `corner` 220×220;
  - `edge` 100×8, with `preserveAspectRatio="none"`;
  - `node` 14×14;
  - `panel` 100×100;
  - `portraitFrame` 100×100, matching the frame, and may overhang it;
  - `meterCap` 64×40, with the bar tip at (0, 20).
- `fill="none"`, and `vector-effect="non-scaling-stroke"` so lines keep their weight when stretched or scaled.
- Every path has class `a` (white web), `b` (stroked `--accent`) or `c` (stroked `--accent2`, lightened), coloured by `ui/decor.css`. Fades use `stroke-opacity`.
- No scripts, images or text.
- With `decor: null`, or `ui.showDecor` off, nothing is drawn and the panels are plain.

## 4. Spidass's theme (`fighters/spidass/hud.ts`)
- **Colours:** accent red `#e11d2a`, accent2 blue `#1746c9`.
- **Webs:** angular, straight segments between strands, never curves. Each ring segment sags toward its corner.

The drawings:
- **`corner`:** seven strands and six rings, the third ring red and the fifth blue.
- **`panel`:** five strands and four rings, fading outward.
- **`portraitFrame`:** a five-strand web at the frame's top left and bottom right.
- **`edge`:** two strands, one white and one red, tied by a zigzag.
- **`node`:** an eight-point star with a red diamond.
- **`meterCap`:** six strands fanning from the tip, crossed by three rings, the middle one red.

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
- **Plate:** a slanted `--surface` slab behind the name and bar; the portrait and the underline are `--accent`.
- **Tag chip:** the roster `tag`, in a small chip before the name. The local card's chip is white; opponents' chips are filled with their accent. The chip, the local theme's portrait frame and the top edge are what mark the player.
- **Bar:** the lap meter (§7).
- **Status chips:** up to 3 under the bar, from `status(out)`, polled at the HUD rate and rewritten only when the list changes. Each is a solid accent block with an ink rim.
  - Spidass's come from its modules' `statusTag?()`, in module order: TETHERED (an enemy is webbed; swinging has no chip), ON WALL, DRONE (deployed).
  - The dummy's come from `TrainingDummy.statusTags(out)`: STUNNED (in hitstun), WEBBED (held on a line), REELED (being yanked in).
- **Stack:** the top-right region holds every opponent. The first card is large and any others are compact. Only the dummy exists: don't add fake opponents.

## 7. Damage meter (bottom centre) and laps
`PlayerMeter` is today's `PlayerCard`, renamed: the local player's 72 px percent over the 520×32 slanted bar, with the theme's caps and hairlines (§3). The name label goes, because the top-left card shows it.

**No maximum.** The bar fills once every `ui.meterLap` percent (default 100), then starts again:
- `meterLaps(percent, lap)` → `{ laps, fill }`. `laps` is the number of whole laps completed; `fill` is how far into the current one, 0..1. It's pure and tested: 0, 99, 100, 250, a negative, and the exact lap edge.
- **Completed laps:** the track under the fill shows full, in `percentColor(laps × lap)` at 60 % brightness.
- **Current lap:** the fill, accent fading to `percentColor(percent)`, over a `--surface` track.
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
- The ticks are white with an ink outline, the centre ring `--accent`.
- On target (`aim.target`), the ticks spread by 4 px and turn `--accent`.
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
  - Square cornered, `--surface` with halftone, a 3 px ink rim, a white keyline, standing on 5 px of ink.
  - The label is centred: 21 px letters, 17 px SPACE, 19 px SHIFT and CTRL.
- **Caption (Shift and Ctrl only):** a second line, 13 px. By default "Sprint / Roll" and "Slide".
- **Held:**
  - The cap turns `--accent` and drops 4 px into its slab.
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
**Ability tray.** A `--surface` slab holding the slots:
- square `--accent` tiles with an ink rim, a white keyline and an offset shadow;
- the conic cooldown sweep;
- a white rim while `active`.

It changes in these ways:
- **Slots:** only d1–d4. LMB and RMB move to the mouse.
- **Size:** slots grow to 64 px.
- **Icon:** the ability's icon (§14) fills the middle at 32 px, white with a hard ink shadow.
- **Key:** a mini keycap (the keyboard's cap style, 20×20) sits over the slot's top-left corner.
- **Name:** the slot's `status().label`, 11 px, under the slot.
- **Ready flash:** a bright outline pulse when the cooldown reaches 0.
- **The tray itself:** the theme's `panel` web inside it and its `edge` along the top.

**Mouse.** An SVG about 84×124, in the keycap style: a rounded navy body split into left and right buttons, with a white wheel (MMB) between them.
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
AbilityModule.slotLabel?(slot: AbilitySlot): string | null     // renames another slot while taking its button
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
  - Each fighter's text, icons and decor come from its modules and definition (Spidass §4, J Christ `characters/j-christ.md` §12).
- **Files:** one component per file, ≤ 300 lines.
  - TypeScript: `GameHud` (regions), `FighterCard`, `OpponentStack`, `PlayerMeter`, `DangerMeter`, `ClockView`, `Crosshair`, `KeyboardView`, `MouseView`, `AbilityTray`, `decor.ts`, `portrait.ts`.
  - CSS: `theme.css`, `decor.css`, and one file per component.
- **Out of scope:** pause menus, a character select, settings screens.

## 18. Dynamic ability indicators (phase 4)
Fighter-agnostic. Modules drive them through `AbilityStatus`, and fighters that don't set the new fields look as before. J Christ's uses are in `characters/j-christ.md` §12.
```ts
interface AbilityStatus {
  label: string; cooldown: number; active: boolean;   // as before
  icon?: string;     // replaces the module's static icon while set (e.g. flask ↔ wine glass)
  tint?: string;     // a colour for this slot's icon, caption and held glow (e.g. cyan ↔ burgundy)
  timer?: number;    // seconds left in an effect that's running; shown as digits
  hold?: boolean;    // the key must be held (a channel)
}
```
- **Mouse:** each caption shows its slot's icon (`status.icon`, else the module's icon) at 18 px before the text. `tint` colours the icon, the caption and that button's held glow.
- **Tray:**
  - `tint` colours the tile's icon.
  - A changed `icon` plays a 0.3 s swap flash: the old icon scales out and the new one scales in, with an outline pulse.
  - `timer` draws whole seconds in tile numerals over the icon, plus a ring that drains as it runs out. The ring's length is the timer at its first reading.
  - `hold` adds a small HOLD badge under the key cap.
- **Jump pips:** `Fighter.jumpPips()` returns `{ left, total }` when the active movement profile's jump count differs from the fighter's own, and null otherwise.
  - `KeyboardView` draws `total` small pips inside the Space cap, lit for the jumps left: the ground jump if grounded, plus `airJumpsLeft`.
  - It's polled at the HUD rate and written on change.
- **DOM:** everything above is written only on change, like the rest of the HUD.


## 4V4T4R HUD

- **Themes:** `avatar-air`, `avatar-water`, `avatar-earth`, `avatar-fire` and `avatar-state`. Each sets the accent, the border art and the element pictures (`fighters/4v4t4r/hudArt.ts`), which run down the screen edges, clear of the panels. Avatar State shows all four, and colours its four tiles one per element.
- **Tray:** 1 the element, with a small icon of the next one (the previous while Ctrl is held) · 2 the technique · 3 the stance · 4 Avatar State. Tiles have a fixed width. Charge bars show a tile's `progress`.
- **Mouse:** captions follow element and stance. In Avatar State they read Elements (with ring ammo) and Rebuild.
- **Keyboard:** jet fuel draws as a bar under Space in Air (`jumpMeter`). Avatar State captions Space "Fly up" and Ctrl "Fly down".

Soul sight draws an actor-only mask over the arena, with enemies behind smoke filled in.

## M-Man HUD

- **Theme:** gold on purple, decor in `fighters/mman/definition.ts`; icons in `fighters/mman/icons.ts`.
- **Tray and mouse:** names follow what each button will do now (`characters/m-man.md` §14), with "—" where it can't act. 1 shows laser fuel as its bar; 4 shows its time left.
- **Card tags:** ACCEL, CARRYING, PRIMED, LASER, MUSIC.
- **Keyboard:** Space "Hold to fly", Shift "Dodge"; zooming or flanking, Shift and Ctrl read "Locked".

## F&J HUD

- **Themes:** live accents for the leader (blue for F, gold for J), and two forms, `suit` and `blue`. Names and tags: `characters/f-and-j.md` §16.
- **Flashing tile:** any ability can set `urgent` on its status while now is the moment to press it. The tile flashes white; F&J use it on 2.
- **Forms:** the HUD is rebuilt only for a form listed in the definition's `forms`, and the clock carries on through it.
