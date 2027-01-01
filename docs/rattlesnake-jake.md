# Rattlesnake Jake

A giant rattlesnake in a black hat for the Colosseum, with ammunition belts round his body and a cannon for a rattle. **−** (minus) summons him; P, F4 or F8 clears him. One at a time. Code: `src/combat/enemies/rattlesnake-jake/`, tunables in the F1 section *Rattlesnake Jake (-)*.

He replaced the Basilisk. Its model is saved in `src/combat/enemies/basilisk/` (`basiliskModel()`) and shown by the **Basilisk** button in [the model viewer](http://localhost:5173/gnashers.html). Nothing in the game uses it.

## 1. Size
`anatomy.ts` measures him in M-Men (2.58 m) and in arenas.

| Part | Size |
|---|---|
| Length | a third of the arena wall: 429 m |
| Body | 3 M-Men in **radius** (7.7 m), flat on top |
| Head | 4 M-Men (`HEAD`, 10.3 m) is the unit for reach and hits. He is drawn about 13 m from middle to cheek and half that at the snout (`faceShape.ts`, `SKULL` in `headMesh.ts`) |
| Neck | nine tenths as thick as the trunk |
| Tail | the last 46 m stands up, with a 24 m gun on the end |

*Thickness* scales all but the length. Columns are about 50 m apart, so much above 1.2 he no longer fits between some of them.

## 2. Slithering
- **The body follows the head.** `Trail` records where the head has been, one point a metre, and rounds off any jolt; `Spine.at(back)` reads the middle of the body any distance behind it.
- **Always in S-bends.** `Crawl` steers a course and swings the head either side of it in a regular wave (*Slither bend*), leading the wave so the bends come out round.
- **Never still.** A second, smaller wave (*Body ripple*) keeps running down him, faster than he moves. He speeds up and slows down gradually, and only the belts going off stops him.
- **Flat on the sand.** Ten times a second `Weave.plan` tries a fan of headings, looks about 190 m down each and takes the nearest one that keeps off the walls, the columns and wherever his own body will still be by then. If every way is blocked he climbs over himself on a gentle slope. In the probes 90 % or more of him was on the sand.
- **A way up.** Ahead of the raised tail he lies partly sunk in the sand (`dipAt`), about 2–3 m high, and the tail bends up only after that. One ordinary jump lands on it, and from there his back is a ramp to his head.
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

**The tail gun** (`TailGun`, `Shells`) fires on its own clock, whatever the head is doing. Everything it fires is `Shell size` in radius, goes off on the player, the ground or a wall with a blast that weakens toward its edge, damages breakable walls and passes through Jake himself. The gun can't fire until the whole tail is out of the sand.

- **Before the rage: shells.** It rattles and draws a red line for *Shot warning*, leads the player by *Shot lead*, and fires a brass shell that flies straight. A red cog turning on the sand marks where it will land.
- **In the rage: homing rockets**, 1.25 times as often. Each is launched upward, then curves onto the player at up to *Homing shell turn rate*. Within *Homing stops within* it stops steering (`loose`): a red flash, and the same red cog appears where it will land. That is about a second before it hits. It aims only part of the way ahead of a runner (*Homing shell lead*), so sprinting across its path usually beats it, and so does moving off when it lets go. Standing still or running straight away from it does not.

## 4. Belts, rage and the gun
- Eight belts, the head and the gun are `RattlesnakeJakePart` combatants. They never move when hit and drop any grab at once. The gun's part reaches to the ground, so the raised tail can be hit from the sand.
- While a belt is left, the head and gun are `shielded` (`combat.md`).
- Breaking the last belt shatters the aura and starts the **change**. He neither moves nor attacks throughout, and can be hurt:
  1. `stunned`: he lies dazed for *Stunned when the aura breaks*.
  2. `enrage`, for *Transformation*: he rears up roaring. A burning surge, the colour of his eyes, runs from his head to the gun (`change`, `surge`), which bursts open into a rocket launcher (`armed`) when it arrives. Then a shockwave, and he charges.
- From then on he is **enraged**: the *Enraged* tunables scale his speed, the time between rushes and the time between shots. He also aims faster, accepts a tighter run-up, and the seams between his scales keep smouldering.
- The gun is now an optional target (*Tail gun health*). Once broken it never fires again.
- When the head gives out, he bursts from tail to head.

## 5. Standing on him
`Hide` lays flat-topped links (`physics/SolidTube.ts`) along the body for shots, the camera and running into him. Joints between moving links are bad footing, so a single plate, held exactly against his hide, stays under the player's feet. The links round a rider stop nothing, but stay on the `RIDDEN` layer so that others can ask where his back is: F&J's partner stands on it that way. A rider is carried (`MovementMotor.carry`, published as the snapshot's `carried`) by the motion of that piece of him and eased toward the middle of his back; other coils and slow head bumps can't knock them off. Whoever ends up inside or underneath is slid out sideways, never pressed through the floor.

## 6. Look
- The body and belts are one mesh and one draw, bent along the spine by `rattlesnakeJakeShader.ts`. The keeled scales, dark diamonds, belly plates and tail bands are drawn in the fragment shader. The slice of the mesh matches the colliders.
- `headMesh.ts` is the head: carved in simple proportions, which `faceShape.ts` then turns into the film's: from the front a broad wedge with a blunt snout, heavy cheeks flaring behind it and a low brow, so the flat brim sits right on his eyes. Small pebbled scales, a wide thin frown, eyes far apart under slanting lids. He carries his neck high enough, highest in a charge, for his open jaw to clear the sand (`Crawl.lunge`), and bites from his mouth, `MOUTH` below the middle of his head. `jawRoom.ts` tips his chin up and limits the jaw when there is less room. `neckBend.ts` bends the front 54 m of the drawn body to meet the back of his skull, so they stay joined when he looks round or throws his head back: it joins low, under the hat brim and up against the jaw, and the shader lets the face's scales give way to the neck's one by one; the colliders don't bend with it. Like a real viper's, his fangs fold flat against the roof of his mouth and swing down as it opens. `gearMesh.ts` is the hat, gun and shells. `launcherMesh.ts` is the steam engine his rage bolts on (copper boiler, brass mortar tubes, pipes, gauges, cogs, pistons) and the rockets. `RattlesnakeJakeView`, `GunView`, `LauncherView` and `ShotsView` draw them. Every glow is the ember of his eyes. He turns his head to keep his eyes on the player; they burn brighter when he charges and stay brighter once enraged.
- `vfx/RattlesnakeJakeFx.ts` turns `jake:moment` events into sand, brass, fire and blood through `Gore`'s pools. `ui/BossBar.ts` shows the belts, the head and, once it can be hurt, the gun; it throbs orange while he changes, then says he is enraged.
- Cost on the development machine: 59 FPS in Firefox, about 0.8 ms of simulation and 0.1 ms of view a frame.
