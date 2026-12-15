# Tuning and debug tools

The tuning system is core infrastructure, not a temporary pile of sliders. Every movement task is tuned through it.

## 1. Param schemas (`config/params.ts`)
```ts
num(label, def, min, max, step, unit?, opts?)      // opts: { hint?: string; applies?: Applies }
int(label, def, min, max, unit?, opts?)
bool(label, def, opts?)
choice(label, def, options: readonly string[], opts?)
type Applies = 'live' | 'next-action' | 'rebuild' | 'reload';   // default 'live'

export const groundSection = defineSection({
  id: 'ground', label: 'General movement', scope: 'fighter', order: 10, collapsed: false,
  params: {
    runSpeed: num('Run speed', 8, 2, 30, 0.1, 'm/s'),
    // …
  },
});
export type GroundTuning = SectionValues<typeof groundSection>;   // { runSpeed: number; … }
```
- `scope: 'fighter'` sections are instanced per fighter (key `spidass.ground`). `scope: 'common'` sections exist once (key `camera`).
- Movement schemas live in `movement/tuning.ts`. Ability schemas live next to their ability (`spidass/webSwing/tuning.ts`). Common schemas live in `config/sections/`.
- A unit test asserts, for every registered schema: `min ≤ default ≤ max`, `step > 0`, a unique key, a non-empty label.

## 2. TuningStore (`config/TuningStore.ts`)
```ts
const ground = store.register(groundSection, { owner: 'spidass', defaults: def.tuning?.ground });
ground.runSpeed                         // live value; read it where it's used, every tick
store.set('spidass.ground', 'runSpeed', 10)
store.reset(key, param); store.resetSection(key); store.resetAll({ owner? })
store.isOverridden(key, param); store.effectiveDefault(key, param)
store.onChange((key, param, value) => …) → unsubscribe
store.exportOverrides(): string;  store.importOverrides(json): { applied: number; rejected: string[] }
store.applyPreset(presetId, owner)
store.sections({ owner? }) → RegisteredSection[]       // for the panel
```
- **Live object contract.** `register` returns one mutable object per section, and `set` writes into it in place. Systems keep the object reference and read fields at use time. Allowed: `const g = this.air.gravity` at the top of a tick function. Forbidden: `this.gravity = air.gravity` in a constructor.
- **Validation:** clamp to [min, max]; round ints; reject NaN/non-finite (keep the old value); bools and choices are type-checked.
- **Defaults:** effective default = schema default, overlaid with the fighter's `tuning` overrides.
- **Persistence:** localStorage key `copyrite-strike:tuning:v1` stores *only overrides*, meaning params whose value ≠ effective default: `{ [sectionKey]: { [param]: value } }`. Writes are debounced (250 ms). On `register`, stored overrides are applied (clamped, with unknown keys dropped and logged). A side effect worth knowing: changing a default in code takes effect for everyone who hasn't overridden that param.
- **Reset:** `reset` deletes the override and restores the effective default. Reset-all clears every override for that owner (or everything).
- Panel UI state (open sections, panel visibility) is stored separately under `copyrite-strike:panel:v1`.

### When a change takes effect (`applies`)
| Value | Meaning | Examples |
|---|---|---|
| `live` | the next tick or frame | gravity, speeds, slide friction (affects an ongoing slide), camera |
| `next-action` | captured at action start | rollDuration |
| `rebuild` | an `onChange` subscriber rebuilds something immediately | shadow map size, KCC step/slope settings |
| `reload` | needs a page reload (the panel shows a badge) | antialias |

## 3. Presets (`config/presets.ts`)
A preset is a set of **multipliers on the active fighter's effective defaults**, so it works for any fighter. Applying one resets that fighter's sections and then writes the scaled values as overrides (persisted like any edit). Sections the fighter lacks are skipped.

| Preset | Multipliers |
|---|---|
| Default | none (resets fighter sections) |
| Fast | ground: runSpeed, sprintSpeed, groundAccel, sprintAccel ×1.3; roll.rollSpeed ×1.25; air.airAccel ×1.2 |
| High momentum | ground.groundFriction ×0.4, groundDecel ×0.6, groundTurnGrip ×0.7; slide.slideFriction ×0.5; air.airFriction ×0.3; webSwing.swingDrag ×0.3 |
| Low gravity | air: gravity ×0.5, fallGravityMultiplier ×0.8, maxFallSpeed ×0.6 |

## 4. Export / import and baking
"Copy JSON" puts this on the clipboard:
```json
{ "version": 1, "fighter": "spidass", "overrides": { "spidass.ground": { "runSpeed": 10.5 }, "camera": { "fovBase": 75 } } }
```
"Import JSON" accepts the same format (a textarea dialog). Baking: the user pastes the JSON to an implementation session. Fighter-scoped values go into `fighters/<id>/definition.ts` `tuning`, and common values go into schema defaults. Then the user presses *Reset all*.

## 5. Panel (`debug/panel/TuningPanel.ts` + `panel.css`)
- An HTML/CSS overlay fixed to the right, 360 px wide, scrollable, dark and translucent, small type, tabular numbers. Zero per-frame work: the DOM updates only on store changes.
- F1 toggles it (via the `debug.panel` binding). Hiding it never touches values.
- **Header:** title + active fighter, preset `<select>`, buttons *Reset all*, *Copy JSON*, *Import JSON*, *Hide*.
- **Body:** the fighter group first, then the Common group. Each section is a `<details>` whose summary shows its label, a count of modified params, and a section reset button. Open/closed state persists.
- **Row:** label (hint in `title`) · range slider · number input · unit · ↺ (enabled only when overridden) · the label turns the accent color when modified · a badge for non-`live` params. Bools use a checkbox, choices a `<select>`.
- Slider `input` calls `store.set` while dragging. The number input commits on `change`/Enter and then shows the clamped value. Arrow keys step.
- The panel subscribes to `store.onChange` to refresh rows after presets, imports and resets.
- Section order:
  - Fighter: General movement (`ground`), Jumping (`air`), Sliding (`slide`), Rolling (`roll`), then ability sections (Web swinging), then Collision (collapsed).
  - Common: Camera, Input, Graphics, Debug.

## 6. `debug` section (common) and time controls
| Key | Default | Notes |
|---|---|---|
| showHud | true when `?debug=1` | F2 |
| showSpeedGraph | true | |
| drawEnabled | false | F3, master switch for the draws below |
| showVelocity, showCapsule, showGroundProbe, showAnchors, showCollisionNormals | true | per-category (only while drawEnabled) |
| showTether | true | gameplay tether visibility (independent of drawEnabled) |
| timeScale | 1 (0.05–2) | slow motion: scales accumulator input, DT stays fixed |
| fpsCap | off (off / 30 / 45 / 60) | render throttle, to prove frame-rate independence |

The Debug section also has buttons: *Pause / Resume*, *Step 1 tick* (works while paused), *Respawn* (also F4; automatic below y = −30).

## 7. HUD (`debug/Hud.ts`, F2)
Monospace text in the debug panel at the top right, under the opponent cards (gui.md §11), updated at 10 Hz from the latest snapshot and telemetry:
```
FPS 60 (16.6 ms) · ticks/frame 1 · dropped 0 · scale 1.00 · draws 42 · tris 81k
state slide 0.42 s · pose slide · profile low · headBlocked no
speedH 17.3 m/s · vy −0.0 · grounded yes · slope 0°
air jumps 1 · coyote – · buffered: jump – slide – dodge –
sprint held/confirmed · roll cooldown 0.00
swing A12 · rope 24.6/24.6 m · |v| 28.4
last jump: apex 3.51 m · air 0.85 s · dist 7.7 m
last slide: 19.6 m · 1.40 s · 21.0 → 7.0 m/s · last roll 4.4 m
```

## 8. Telemetry and speed graph
- `Telemetry.ts` (sim side, no allocation): a ring buffer of 300 tick samples (sim time, state, speedH, vy, grounded) plus last-action metrics computed from motor events. Jump: start position/time → max height, airtime and horizontal distance at landing. Slide: distance, duration, entry/exit speed. Roll: distance. Swing: duration, max speed, release speed.
- `SpeedGraph.ts`: a 400×70 canvas at the bottom of the debug panel that redraws at 30 Hz. Lines for horizontal speed (white) and vertical velocity (cyan), a background band colored by state, and guide lines at runSpeed and sprintSpeed. It shows acceleration curves, slide decay and swing arcs at a glance.

## 9. DebugDraw (`debug/DebugDraw.ts`)
An immediate-mode API: `line`, `arrow`, `cross`, `circle`, `wireSphere`, `wireCapsule`. It is one `LineSegments` with a preallocated vertex buffer (8k vertices), `depthTest: false`, reset every frame through `drawRange`. Callers guard with `if (debug.on('anchors'))`, so it costs nothing when disabled.

| Category | Draws |
|---|---|
| velocity | arrow from the chest, 0.1 m per m/s, colored by state; thin grey wishDir arrow |
| capsule | wire capsule: green standing, yellow low, red headBlocked |
| groundProbe | probe ray, hit cross, normal; green grounded, red not |
| anchors | crosses: dim out of range, white in range, teal current best candidate, magenta attached |
| collisionNormals | the last tick's KCC collision normals |

## 10. Adding a tunable (checklist)
1. Add it to the right schema with label, unit, range, step and default (plus `applies` if it isn't live).
2. If a fighter needs a different default, add it to that fighter's `tuning` overrides.
3. Read it from the live section object at use time.
4. If it needs a rebuild, subscribe with `store.onChange` and filter by key.
5. Nothing else: the panel, persistence, reset and export pick it up automatically.
