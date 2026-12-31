# Rattlesnake Jake

A giant rattlesnake in a black hat for the Colosseum, with ammunition belts round his body and a cannon for a rattle. **−** (minus) summons him; P, F4 or F8 clears him. One at a time. Code: `src/combat/enemies/rattlesnake-jake/`, tunables in the F1 section *Rattlesnake Jake (-)*.

He replaced the Basilisk. Its model is saved in `src/combat/enemies/basilisk/` (`basiliskModel()`) and shown by the **Basilisk** button in [the model viewer](http://localhost:5173/gnashers.html). Nothing in the game uses it.

## 1. Size
`anatomy.ts` measures him in M-Men (2.58 m) and in arenas.

| Part | Size |
|---|---|
| Length | a third of the arena wall: 429 m |
| Body | 3 M-Men in **radius** (7.7 m), flat on top |
| Head | 4 M-Men from middle to cheek (10.3 m) |
| Tail | the last 46 m stands up, with a 24 m gun on the end |

*Thickness* scales all but the length. Columns are about 50 m apart, so much above 1.2 he no longer fits between some of them.

## 2. Slithering
- **The body follows the head.** `Trail` records where the head has been, one point a metre, and rounds off any jolt; `Spine.at(back)` reads the middle of the body any distance behind it.
- **Always in S-bends.** `Crawl` steers a course and swings the head either side of it in a regular wave (*Slither bend*), leading the wave so the bends come out round.
- **Never still.** A second, smaller wave (*Body ripple*) keeps running down him, faster than he moves. He speeds up and slows down gradually, and only the belts going off stops him.
- **Flat on the sand.** Ten times a second `Weave.plan` tries a fan of headings, looks about 190 m down each and takes the nearest one that keeps off the walls, the columns and wherever his own body will still be by then. If every way is blocked he climbs over himself on a gentle slope. In the probes 90 % or more of him was on the sand.
- **Clearance.** He is pushed out of columns, the tower, the wall and GOLB once he has landed.

## 3. Attacks

| Phase | What happens |
|---|---|
| `erupt` | bursts from the sand across the arena |
| `slither` | winds among the columns for about *Time between rushes* |
| `stalk` | comes round at the player and waits for a clear run |
| `warn` | rears up, mouth wide, and swings his head round to face them |
| `rush` | charges, swerving round columns. He stops turning once lined up within *Rush stops turning within*, so a late sidestep works |
| `recover` | slides on after a miss, slower and dazed for *Dazed by hitting a column* if he hit one |

**The tail gun** (`TailGun`, `Shells`) fires on its own clock, whatever the head is doing. It rattles and draws a red line for *Shot warning*, leads the player by *Shot lead*, and fires a shell about 4 m thick. A red ring marks where the shell will land. It goes off on the player, the ground or a wall, with a blast that weakens toward its edge; it damages breakable walls and passes through Jake himself. The gun can't fire until the whole tail is out of the sand.

## 4. Belts, rage and the gun
- Eight belts, the head and the gun are `RattlesnakeJakePart` combatants. They never move when hit and drop any grab at once. The gun's part reaches to the ground, so the raised tail can be hit from the sand.
- While a belt is left, the head and gun are `shielded` (`combat.md`).
- Breaking the last belt shatters the aura and stuns him for *Stunned when the aura breaks*. Then he is **enraged** until he dies: the four *Enraged* tunables scale his speed, the time between rushes, the time between shots and the shell speed. He also aims faster and accepts a tighter run-up.
- The gun is now an optional target (*Tail gun health*). Once broken it never fires again.
- When the head gives out, he bursts from tail to head.

## 5. Standing on him
`Hide` lays flat-topped links (`physics/SolidTube.ts`) along the body for shots, the camera and running into him. Joints between moving links are bad footing, so a single plate, held exactly against his hide, stays under the player's feet. A rider is carried by the motion of that piece of him and eased toward the middle of his back; other coils and slow head bumps can't knock them off. Whoever ends up inside or underneath is slid out sideways, never pressed through the floor.

## 6. Look
- The body and belts are one mesh and one draw, bent along the spine by `rattlesnakeJakeShader.ts`. The keeled scales, dark diamonds, belly plates and tail bands are drawn in the fragment shader. The slice of the mesh matches the colliders.
- `headMesh.ts` is the head, `gearMesh.ts` the hat, gun and shells, `RattlesnakeJakeView` and `GunView` draw them. He turns his head to keep his eyes on the player; they burn brighter when he charges and stay brighter once enraged.
- `vfx/RattlesnakeJakeFx.ts` turns `jake:moment` events into sand, brass, fire and blood through `Gore`'s pools. `ui/BossBar.ts` shows the belts, the head and, once it can be hurt, the gun.
- Cost on the development machine: 59 FPS in Firefox, about 0.8 ms of simulation and 0.1 ms of view a frame.
