# Spidass kit

Spidass's traversal and attacks, built on the motor (`movement-system.md`), abilities (`architecture.md` §4) and combat (`combat.md`).
- Everything here lives in `fighters/spidass/`. Shared code never names these modules.
- Each section ends with its tuning section: `key default`, with a range in brackets when it isn't 0 to about 3× the default. Every section is fighter-scoped (`spidass.<id>`).

## 1. Input map, definition, shared rules
| Input | Context | Move | Module (slot) |
|---|---|---|---|
| RMB hold | crosshair on an enemy at the press | enemy tether; release = yank | `WebSwingAbility` (secondary) |
| RMB hold | otherwise | web swing | same |
| LMB press | swinging | web zip | same (claims LMB) |
| LMB press | holding an enemy tether | drop kick | same (claims LMB) |
| LMB press | within an air jump's flip | 5-web spread as the flip ends | `WebShooterAbility` (primary, claims) |
| LMB hold | otherwise | web shots, auto-fire | same |
| 1 | — | electric web (hitscan) | `ElectricWebAbility` (d1) |
| 2 | — | concussive 360 | `ConcussiveBlastAbility` (d2) |
| 3 | — | spider drone; again = recall it above you | `SpiderDroneAbility` (d3) |
| 4 | — | web bomb | `WebBombAbility` (d4) |
| move into a wall | in the air, or sprinting on the ground | wall crawl | `WallCrawlAbility` (passive) |
| Space | wall crawling | wall jump | `WallCrawlState` |
| Shift tap | in the air | air roll | core (`movement-system.md` §8) |

**Definition changes:**
- `abilities: { secondary, primary, d1, d2, d3, d4 }` in that order: the web line must claim LMB presses before the shooter sees them.
- `passives: [WallCrawlAbility]`.
- `capabilities.airRoll: true`.
- Body `{ radius: 0.4, standingHeight: 2.05, lowHeight: 1.0, tetherOrigin: 1.55 }`. The model scales with it (≈ 1.14×).

**Shared rules:**
- **Busy states:** no ability starts during `roll`, `airRoll`, `spidass.webZip` or `spidass.webKick`. Presses there are ignored, not queued.
- **Hand points** (sim, `spidass/hands.ts`): feet + up·(0.8·standingHeight) + facingRight·(±0.32) + facingForward·0.25. Shots alternate hands.
- **`ability:used`:** every move emits it with `{ ability, variant?, hand?, x?, y?, z? }` (x/y/z = an end or target point). The presenter and VFX react to it. Ability ids are `spidass.<module>`.

## 2. Web zip (`spidass.webZip`, LMB while swinging)
A state: profile `standing`, no snap, `project` response, pose `zip`. The rope stays attached during the zip.
```
enter: dir = normalize(A − o)
update: dir re-aimed at A each tick; v = lerp(v, dir·zipSpeed, 1 − e^(−zipSnap·dt)); no gravity; face dirH
  Space pressed   → slingshot: v.y += zipJumpUp; emit jumped{kind:'zip'}; → air (doesn't spend an air jump)
  RMB released    → air, velocity kept
  t ≥ zipMaxTime  → air
postMove:
  wall.touching and wall.normal·dir < −0.5 and wallCrawl can enter → spidass.wallCrawl { fromZip: true }
  |A − o| ≤ zipArriveDistance → v = dir·|v|·zipExitCarry + up·zipArrivePop; → air
exit: release the rope (attachPoint = null, ability:released); RMB must be pressed again before the next attach
```
`webZip`: zipSpeed 42 m/s (10–80) · zipSnap 14 /s · zipArriveDistance 1.5 m · zipExitCarry 0.5 (0–1) · zipArrivePop 10 m/s · zipJumpUp 12 m/s · zipMaxTime 1.5 s.

## 3. Wall crawl and wall jump (`spidass.wallCrawl`, passive)
Uses `ctx.wall` (the motor's wall contacts). The capsule stays upright; only the model turns onto the wall.

**Enter.** The ability requests the state on any tick where all of these hold:
- the state is `air`, or `ground` with sprintHeld;
- `wall.touching`, wishMag > 0, and wishDir·(−n) ≥ cos(wallEnterAngle);
- the wall is tall: a ray from feet + up·(standingHeight − 0.1) along −n hits within radius + 0.4 m. Curbs and step boxes fail this;
- at least `wallReattachCooldown` has passed since leaving a wall.

A zip arrival enters directly. Entering from the ground turns horizontal speed into climb speed: v_up = speedH·wallRunCarry, which then eases to crawl speed.

**State** (profile `standing`, no snap, `project`, pose `wallCrawl`):
```
enter: n = wall.normal; facingYaw = yaw(−n); if wallRefillsAirMoves: refill air jumps and rolls
       v = in-plane part of v (+ wall-run carry); remember the zip arrival time if fromZip
update:
  up' = normalize(UP − (UP·n)n); side' = normalize(camRightH − (camRightH·n)n)   // A/D follow the screen
  f = wishDir·camForwardH; r = wishDir·camRightH                                  // input back to W/S and A/D
  target = (up'·f + side'·r) · (sprintHeld ? crawlSprintSpeed : crawlSpeed)
  v = moveToward(v, target, crawlAccel·dt)               // no gravity: it sticks
  ctx.setDesiredMove(v·dt − n·wallStickDistance)          // keeps contact, so the KCC keeps reporting the wall
  consume('jump') → wall jump:
      aim = camForwardH with any into-wall part removed
      v = n·wallJumpOut + UP·wallJumpUp + normalize(aim)·wallJumpAim
      within zipJumpWindow of a zip arrival: v += normalize(v)·zipJumpBonus
      emit jumped{kind:'wall'}; → air { jumped: true }
  slide pressed → v = n·3; → air
postMove:
  touching: n = n damped toward wall.normal (bends, inner corners)
  not touching for wallLoseTime:
      last input was up, and a ray at chest height along −n hits nothing → mantle: v = UP·mantleUpSpeed − n·mantleForwardSpeed; → air
      otherwise → air
  grounded and v·up' ≤ 0 → ground
exit: start wallReattachCooldown
```
Limits, by design: no ceilings; no wrapping round outer corners (you drop off); no crawling on the dummy.
`wallCrawl`: wallEnterAngle 50° (0–90) · crawlSpeed 6 m/s · crawlSprintSpeed 11 m/s · crawlAccel 40 m/s² · wallStickDistance 0.05 m (0–0.2) · wallRunCarry 0.7 (0–1.5) · wallJumpOut 10 m/s · wallJumpUp 12 m/s · wallJumpAim 6 m/s · zipJumpWindow 0.3 s (0–1) · zipJumpBonus 10 m/s · mantleUpSpeed 9 m/s · mantleForwardSpeed 5 m/s · wallLoseTime 0.1 s (0–0.5) · wallReattachCooldown 0.25 s (0–1) · wallRefillsAirMoves true.

## 4. Enemy tether, yank and drop kick (in `WebSwingAbility`)
**Target on press.** When RMB is pressed, try `combat.findInCone(aim.origin, aim.dir, tetherTargetAngle, tetherRange, line of sight)` first. A target means an enemy tether; no target means the normal anchor swing. Enemies win only on the press tick.

**Hold.** There is no motor state, so Spidass moves normally.
- Each tick, set `target.tether = { point: right hand, length, holdDrag: tetherHoldDrag }`. `length` is the distance at attach and never grows, so walking away drags the target along.
- The tether visual runs from the hand to the target's chest.
- The tether breaks past `tetherBreakDistance` or when the target resets.

**Release → yank.** Clear the tether, `dealHit` `yankDamage`, then set `target.reel`: it flies straight at a point `yankStopDistance` in front of Spidass (who may move), ignoring gravity, at `yankSpeed + yankSpeedPerMetre · distance`. On arrival it hops up by `yankPopUp` and is stunned for `yankStun`, ready for a follow-up. It gives up after `yankMaxTime`.

**LMB while holding → drop kick** (`spidass.webKick`: profile `standing`, no snap, `project`, pose `dropKick`):
```
enter(target): the tether stays
update: dir = normalize(targetChest − chest), re-aimed each tick (homing); v = dir·kickSpeed; no gravity; face dirH
postMove:
  |targetChest − chest| ≤ kickContactRange + both radii → contact:
      clear the tether; dealHit(target, kick spec, dirH, 'spidass', 'spidass.webKick')
      v = −dirH·kickBounceBack + UP·kickBounceUp        // flip back, away from where you sent them
      refill air jumps
      emit ability:used{ ability:'spidass.webKick', variant:'contact' }   // presenter backflips
      → air
  wall.touching with wall.normal·dir < −0.5, or t ≥ kickMaxTime → clear the tether; → air
```
`webTether`: tetherTargetAngle 10° (1–30) · tetherRange 45 m · tetherBreakDistance 60 m · tetherHoldDrag 4 /s · yankSpeed 30 m/s · yankSpeedPerMetre 2.5 /s · yankStopDistance 1.3 m · yankPopUp 5 m/s · yankStun 0.35 s · yankMaxTime 0.8 s · yankDamage 4 % · kickSpeed 40 m/s · kickMaxTime 0.8 s · kickContactRange 0.6 m · kickDamage 12 % · kickBaseKnockback 9 · kickKnockbackGrowth 20 · kickLaunchAngle 35° (0–90) · kickBounceBack 10 m/s · kickBounceUp 12 m/s.

## 5. Web shooter (`WebShooterAbility`, LMB)
- **Hold:**
  - The first shot fires on the press tick. After that, one every 1/fireRate s, while the button is held, the press is unclaimed and Spidass isn't busy.
  - Projectile kind `web`: it flies from the next hand toward `aim.point` at webSpeed.
  - It flies straight for webStraightTime, then webDropGravity pulls it down (the fall-off), and it expires after webLifetime. It splats on walls.
  - Spidass keeps moving normally, but turns to face the aim while shooting and for shotFaceTime after (`motor.face`), except on a wall.
  - Webs are drawn as strands trailing back toward the hand (`vfx` `webStrandLength`, `webStrandWidth`).
- **Double-jump spread:**
  - An LMB press within `air.flipDuration` after `movement:airJumped` claims the press. The air-jump time is recorded from the event, in sim time.
  - It schedules a spread at airJumpTime + flipDuration·spreadTiming: spreadCount webs (kind `webSpread`) from the chest, fanned evenly over spreadAngle horizontally around the aim direction.
  - One spread per air jump.
  - `flipDuration` now also times gameplay: drop its "Visual only" hint.

`webShooter`: fireRate 10 /s (1–30) · shotFaceTime 0.35 s · webSpeed 70 m/s · webStraightTime 0.25 s · webDropGravity 30 m/s² · webLifetime 1.6 s · webRadius 0.15 m · webDamage 1.5 % · webBaseKnockback 3 · webKnockbackGrowth 1.5 · webLaunchAngle 15° · spreadCount 5 (int 1–11) · spreadAngle 40° (0–120) · spreadTiming 0.8 (0–1) · spreadDamage 3 % · spreadBaseKnockback 3 · spreadKnockbackGrowth 4 · spreadLaunchAngle 25°.

## 6. Electric web (1)
- **A web first, then the current.** It always goes out: to `aim.target` if it is within electricRange (and follows them), otherwise to the aim point, clipped to electricRange.
- After webTravelTime the shock arrives: `dealHit` with `stun: electricStun` and `effect: 'electric'` on whoever it stuck to, else on anyone within webTouchRadius of the line.
- **Look (`vfx/ShockWeb`):** a white line flying out from the hand, then two jittering cyan arcs along it and forks at the end for the shock time. The target flickers and jitters for the stun (`combat.md` §8).

`electricWeb`: cooldown 2.5 s · electricRange 60 m · webTravelTime 0.12 s · webTouchRadius 0.5 m · electricDamage 8 % · electricBaseKnockback 3 · electricKnockbackGrowth 8 · electricLaunchAngle 20° · electricStun 0.6 s (0–3).

## 7. Concussive 360 (2)
- **The spin:** Spidass spins once over spinDuration with both arms out. He fires ringWebCount webs (kind `concussive`) evenly around 360° in the horizontal plane at chest height, released in angle order as he turns, alternating hands.
- **The shockwave:** at the start, everyone within shockRadius is hit, directed away from Spidass. Movement is unaffected.
- **Look:** a fast yaw spin of the model, and an expanding translucent ring at chest height (`vfx/Shockwave`).

`concussiveBlast`: cooldown 5 s · spinDuration 0.4 s · ringWebCount 12 (int 4–24) · ringWebSpeed 45 m/s · ringWebLifetime 0.8 s · ringWebRadius 0.3 m · ringWebDamage 3 % · ringWebBaseKnockback 8 · ringWebKnockbackGrowth 14 · ringWebLaunchAngle 30° · shockRadius 4 m · shockDamage 5 % · shockBaseKnockback 12 · shockKnockbackGrowth 18 · shockLaunchAngle 40°.

## 8. Spider drone (3)
**Casting.** There is only ever one drone.
- Press 3 with no drone and it launches from the hand. Press 3 again (when not webbed to it) and it is recalled.
- Either way its home becomes player feet + up·droneHeight, and it flies there at up to droneTravelSpeed. It never teleports.

**Wandering at home.** The target is `home + (R·sin ωt, droneBob·sin 1.7ωt, R·sin 0.6ωt)`, with R = droneWanderRadius and ω = droneWanderSpeed / R, in sim time.

**Anchor.**
- The drone owns an `Anchor` with `priority: true`. `AnchorRegistry.addDynamic` adds it, and its position is moved each tick.
- `selectAnchor` returns a priority anchor before any static one when it is within priorityRange along the ground (height doesn't count), within priorityAngle of the crosshair and in sight. Otherwise it ignores it. An enemy under the crosshair still takes the web.
- `webSwing`: priorityRange 25 m · priorityAngle 25°.
- The swing and zip mark `anchor.use`; the drone reads it.

**Flying it (swinging from the drone).**
- WASD flies it (camera-relative, droneDriveSpeed), Space climbs and Ctrl/C descends (droneClimbSpeed), never below droneMinHeight. Spidass hangs: no swing steering, droneSwingDrag calms him, and touching the ground doesn't detach.
- LMB zips only when the drone is within zipDroneAngle of the crosshair; otherwise it shoots.
- Letting go of RMB releases as usual, and the drone wanders from where it was left.

**Look:** an original spider-bot scaled by droneSize: a rounded body, six thin bent legs that twitch, one teal eye band and two thruster glows. It banks toward its travel direction. Debug draw marks its anchor.

`spiderDrone`: cooldown 1 s · droneSize 3.5 · droneHeight 22 m (2–60) · droneTravelSpeed 30 m/s · droneDriveSpeed 18 m/s · droneClimbSpeed 12 m/s · droneDriveAccel 50 m/s² · droneMinHeight 3 m · droneWanderRadius 6 m · droneWanderSpeed 2.5 m/s · droneBob 0.6 m.

## 9. Web bomb (4)
**The throw.** Thrown from the right hand as kind `webBomb` (no direct hit):
- velocity = aim direction·throwSpeed + up·throwUp;
- gravity bombGravity from the start, with no straight phase;
- lifetime fuseTime.

It explodes on its first impact (world or combatant) or when the fuse runs out.

**The explosion:**
- **Blast:** every combatant within blastRadius is hit. Damage falls linearly from blastDamage at the centre to blastDamage·blastEdgeFactor at the edge. The direction is centre → target, or straight up when the target is directly above.
- **Shards:** shardCount `webShard` projectiles in a fixed pattern (golden-angle azimuths, elevations 15–60°), each a small hit, lasting shardLifetime. They splat. They pass through anyone the blast caught, so a shard can't cancel the blast's launch.
- Emit `combat:explosion`.

**Look:** a white wrapped sphere with a blinking teal light, a sidearm throw, an additive flash sphere growing to blastRadius over 0.15 s (`vfx/ExplosionFlash`), then the shards and splats.

`webBomb`: cooldown 6 s · throwSpeed 55 m/s · throwUp 1 m/s · bombGravity 8 m/s² · fuseTime 2 s · blastRadius 5 m · blastDamage 9 % · blastEdgeFactor 0.5 (0–1) · blastBaseKnockback 10 · blastKnockbackGrowth 16 · blastLaunchAngle 45° · shardCount 8 (int 0–24) · shardSpeed 22 m/s · shardDamage 2 % · shardBaseKnockback 3 · shardKnockbackGrowth 3 · shardLaunchAngle 30°.

## 10. Damage values (defaults; all tunable)
Launch speeds are on the dummy (weight 100) with `knockbackScale` 1.
| Move | Damage % | Knockback base / growth | Angle | Launch at 0 % → ≈100 % (m/s) |
|---|---|---|---|---|
| Web shot (LMB) | 1.5 | 3 / 1.5 | 15° | 3 → 4 (a nudge; it racks up %) |
| Web spread (×5) | 3 each | 3 / 4 | 25° | 3.1 → 5.9 |
| Web yank (RMB release) | 4 | reel | — | 30 + 2.5 per metre |
| Drop kick | 12 | 9 / 20 | 35° | 12 → 31 |
| Electric web (1) | 8 | 3 / 8 | 20° | 3.6 → 10.4, + 0.6 s stun |
| Concussive shockwave (2) | 5 | 12 / 18 | 40° | 12.7 → 26 |
| Concussive web (2, ×12) | 3 each | 8 / 14 | 30° | 8.3 → 18 |
| Web bomb blast (4) | 9 → 4.5 at the edge | 10 / 16 | 45° | 11.4 → 25 |
| Bomb shard (4, ×8) | 2 each | 3 / 3 | 30° | 3 → 5 |
| Spider drone (3) | — | — | — | anchor only |

## 11. Animations (presenter, read-only)
| Trigger | Animation |
|---|---|
| pose `swing` | body aligned to the rope (≤ 75° from vertical, smoothed); tether arm straight along the rope; free arm reaches forward on the upswing; legs trail the velocity and tuck near the bottom of the arc; yaw into the velocity. A release faster than 20 m/s adds a front-flip flourish |
| `airJumped{dir}` | a 360° flip about `up × dir` over flipDuration, tucked mid-flip: W front, S back, A/D side, diagonals between |
| `jumped{kind:'slide'}` | a corkscrew: a 360° twist about the travel direction over 1.2·flipDuration, legs together, arms in |
| pose `airRoll` | a tucked somersault toward the roll direction, about 0.35 s |
| pose `wallCrawl` | the model turned so its chest faces the wall and its head points along the climb direction (smoothed); a diagonal crawl cycle (left arm with right leg) driven by distance moved; idle: a low spider crouch with the head turned toward the camera |
| pose `zip` | body stretched toward the anchor, both arms forward, legs trailing |
| pose `dropKick` | body horizontal, both legs straight at the target, arms back; on contact, a backflip |
| web shot | the firing arm snaps to the shot direction with a small recoil, alternating hands |
| electric web | the firing arm thrusts out with the web |
| concussive 360 | a full yaw spin over spinDuration, both arms straight out |
| drone | the left hand raised as it launches or is recalled |
| bomb | a flat sidearm fling with the right arm |
| yank | the tether arm pulls back hard on release |

Upper-body one-shots layer over the locomotion pose through `ActionLayer`. Full-body moves (kick, spin) override it.
