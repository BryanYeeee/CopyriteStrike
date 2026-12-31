# Basilisk

A giant armoured serpent for the Colosseum. **−** (minus) summons one; P, F4 or F8 clears it. One at a time. Code: `src/combat/enemies/basilisk/`, tunables in the F1 section *Basilisk (-)*.

## 1. Size
`anatomy.ts` measures it in M-Men (2.58 m) and in arenas.

| Part | Size |
|---|---|
| Length | a third of the arena wall: 429 m |
| Body | 3 M-Men in **radius** (7.7 m), so about 15 m thick, with a neck and a long thin tail |
| Head | 4 M-Men from middle to cheek (10.3 m), about 40 m from snout to horns |
| Tail blade | 30 m |

*Thickness* scales all but the length. Columns are about 50 m apart, so much above 1.2 it can no longer fit between some of them.

## 2. Moving
- **The body follows the head.** `Trail` records where the head has been, one point a metre; `Spine.at(back)` reads the middle of the body any distance behind it. Coils stay put while the body pours through them, as a real snake's do.
- **Weaving.** `Weave` picks a column (random, ahead, not visited lately), goes round it on alternate sides, and three times in ten winds right round it. `Crawl` adds a zigzag whose width and length change with every bend, and limits how sharply it turns. It prefers open sand to its own coils.
- **Clearance.** It is pushed out of columns, the tower, the wall and GOLB once he has landed, so no part of the body can pass through them.
- **Crossing itself.** The head climbs over any coil in its way, at most two deep. A coil sinks to the sand again once what held it up has slid out.

## 3. Attacks

| Phase | What happens |
|---|---|
| `erupt` | bursts from the sand across the arena and arches over |
| `slither` | weaves for about *Time between rushes* |
| `stalk` | gets a run-up, comes round at the player and waits for a clear line (6 s at most, then any opening) |
| `warn` | rears up, mouth wide, for *Rush warning* |
| `rush` | charges with its fangs open. It stops turning once lined up within *Rush stops turning within*, so a late sidestep works. It ducks to bite someone behind its own coil |
| `recover` | after a miss, or for *Stunned by hitting a column* if it ran into one: baiting it into a column is the opening |

In practice it rushes every 15–20 s. The **tail blade** swings the whole time and cuts once per pass. A slow head only bumps.

## 4. Rings, aura and head
- Eight armour rings and the head are `BasiliskPart` combatants: balls that ride the spine, never move when hit and drop any grab at once.
- While a ring is left the head is `shielded` (`combat.md`). A hit there only lights up the aura and the rings in the boss bar.
- Breaking the last ring shatters the aura and stuns it for *Stunned when the aura breaks*, head on the sand. From then on its head can be hurt. When the head gives out, the body bursts from tail to head.
- **Solid body.** `Hide` lays capsules (`physics/SolidTube.ts`) along the path, so only the front and tail change from tick to tick. It carries whoever stands on it. Whoever ends up inside or underneath is slid out sideways and never pressed through the floor.

## 5. Look
- The body, spines and rings are one mesh and one draw. The CPU uploads the spine as a small texture and `basiliskShader.ts` bends the mesh along it. Scales, belly plates and the glowing line that feeds the aura are drawn in the fragment shader.
- The head, jaw, tongue and blade are `Sculpt` sweeps with the same lighting. The aura is a hexagon shell that ripples from the point struck.
- `vfx/BasiliskFx.ts` turns `basilisk:moment` events into sand, shards and blood through `Gore`'s pools, with view shakes that weaken with distance. `ui/BossBar.ts` shows the rings and the head's health.
- Cost on the development machine: 60 FPS, about 0.4 ms of simulation and 0.06 ms of view a frame.
