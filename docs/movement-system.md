# Movement system

The motor is the heart of the game. Every number below is a starting default: once implemented, the schemas in `src/movement/tuning.ts`, the camera section and the fighter definitions are authoritative. Don't update the tables in this doc for tuning changes.

## 1. Feel targets
- Input → visible response within one tick. No startup frames on run, jump or slide.
- Momentum is earned and kept: speed from slides, swings and rolls bleeds off gradually and is never clamped away.
- Turning at speed carves arcs (lateral grip) instead of stopping and restarting.
- Every transition carries velocity over. Nothing zeroes velocity except walls, the ceiling and the ground.
- Animation never decides physics. States own velocity; the presentation layer only reads.

## 2. Motor tick pipeline (`MovementMotor.tick(intents, dt)`)
```
 1. Pending ability request? If current.canBeInterrupted?(id) !== false and target.canEnter?() !== false → exit / enter.
 2. current.update(ctx, dt)        // sets ctx.velocity / ctx.facingYaw; may ctx.transition(id, payload)
 3. Transition queued → current.exit(ctx, to); next.enter(ctx, from, payload)   // enter may change velocity this tick
 4. Profile: desired = current.profile(ctx)
       low and currently standing → switch now (feet fixed, can't penetrate)
       standing and currently low → switch only if body.canStand(); else ctx.headBlocked = true
 5. result = body.move(desiredMove ?? velocity·dt, { snap: state.snapToGround && allowSnap, autostep: state.snapToGround })
 6. Collision response (§5), per current.collisionResponse; record ctx.wall (the contact with |n.y| < 0.7 most opposed to the move)
 7. ground = body.probeGround(); update grounded / justLanded / leftGround / timeSinceGrounded
 8. current.postMove(ctx, dt)      // landing, ledge exit, …; may transition
 9. Transition queued → exit / enter
10. simTime += dt, timeInState += dt; prev ← curr snapshot; curr ← new snapshot
```
There are at most two state changes per tick (pre-move and post-move), and no chained transitions.

## 3. State contract (`movement/types.ts`)
```ts
interface MovementState {
  readonly id: string;                         // 'ground' | 'air' | 'slide' | 'roll' | 'airRoll' | 'spidass.webSwing' | …
  readonly snapToGround: boolean;              // KCC snap + autostep allowed
  readonly collisionResponse: 'project' | 'displacement';
  profile(ctx: MotorContext): 'standing' | 'low';
  canEnter?(ctx: MotorContext, payload?: unknown): boolean;
  canBeInterrupted?(byId: string): boolean;    // default true
  enter(ctx: MotorContext, from: string, payload?: unknown): void;
  update(ctx: MotorContext, dt: number): void;
  postMove(ctx: MotorContext, dt: number): void;
  exit(ctx: MotorContext, to: string): void;
  pose(ctx: MotorContext): PoseId;             // presentation mapping, read-only
  progress?(ctx: MotorContext): number;        // 0..1 for timed states (roll), for presentation
}

interface MotorContext {
  velocity: Vector3;            // mutable, world space
  facingYaw: number;            // mutable
  readonly position: Vector3;   // feet
  readonly ground: GroundInfo;  // grounded, normal, slopeDeg, justLanded, leftGround, impactSpeed, timeSinceGrounded
  readonly headBlocked: boolean;
  readonly measuredVy: number;  // last tick's applied.y / dt (ramp launches)
  readonly intents: MovementIntents;   // see input-and-controls.md
  readonly tuning: { ground; air; slide; roll; collision };  // live section objects
  readonly body: FighterDefinition['body'];
  readonly simTime: number;
  readonly timeInState: number;
  airJumpsLeft: number;
  airRollsLeft: number;
  readonly wall: WallInfo;      // touching, normal (horizontal, unit, out of the wall), timeSinceTouch; from step 6
  attachPoint: Vector3 | null;  // set by tether-like states, read by presentation
  transition(id: string, payload?: unknown): void;
  setDesiredMove(move: Vector3): void;   // displacement-mode states override velocity·dt for this tick
  emit: EventBus['emit'];
}

interface MotorSnapshot {   // interpolated for render: position and facingYaw lerp; the rest from the latest tick
  position; velocity; facingYaw; stateId; pose; stateProgress; grounded; groundNormal;
  profile; headBlocked; airJumpsLeft; airRollsLeft; sprintHeld; sprintConfirmed; attachPoint;
  wallTouching; wallNormal; aimDir;   // aimDir = intents.cameraForward, for arm aiming
}
```
Shared helpers (in `locomotion.ts` or `states/common.ts`) keep states from duplicating logic: `tryGroundJump(ctx)`, `tryAirJump(ctx)`, `rotateFacingToward(ctx, dir, rateDeg, dt)`, `canSlide(ctx)`.

## 4. Transitions
| From | Condition (checked in this order) | To |
|---|---|---|
| ground | `consume('jump')` and not headBlocked | air, ground jump |
| ground | `consume('dodge')` and roll cooldown ready | roll |
| ground | `consume('slide')` and speedH ≥ slideMinEntrySpeed | slide |
| ground | postMove: not grounded | air (coyote armed, v.y = max(0, measuredVy)) |
| air | `consume('jump')`, coyote valid | stays air, ground jump (`coyote`) |
| air | `consume('jump')`, airJumpsLeft > 0 | stays air, air jump |
| air | `consume('dodge')`, airRollsLeft > 0 | airRoll (with no rolls left, the press stays buffered for a landing roll) |
| air | postMove: grounded and v.y ≤ 0 | if `consume('jump')` → ground jump, stay air (`buffered`); else if ((slideHeld and slideOnLand) or `consume('slide')`) and speedH ≥ slideMinEntrySpeed → slide; else if dodge buffered → roll; else ground |
| slide | `consume('jump')` and not headBlocked | air, slide jump |
| slide | `consume('dodge')` | roll |
| slide | speedH < slideExitSpeed, or (!slideHeld and t ≥ slideMinDuration), or (slideMaxDuration > 0 and t ≥ slideMaxDuration) | ground (stays low while headBlocked) |
| slide / roll | postMove: not grounded | air (no coyote from a roll) |
| roll | `consume('jump')` and t ≥ rollJumpCancel × duration and not headBlocked | air, ground jump |
| roll | t ≥ duration | ground |
| airRoll | jump buffered and airJumpsLeft > 0, or t ≥ airRollDuration | air (which then consumes the jump) |
| airRoll | postMove: grounded | roll (ground if the roll is cooling down); emit landed; refill air jumps and rolls |
| any | ability request (e.g. web attach) | ability state |
| spidass.webSwing | §13 | air / ground |

`consume(action, window)` comes from the ActionBuffer: true once if the action was pressed within `window` seconds. The same call covers "pressed now" and "pressed slightly early" (buffering). A press that isn't consumed expires on its own.

## 5. Body, ground and collision
**Capsule profiles.** `standing` (height `body.standingHeight`) and `low` (`body.lowHeight`), both feet-anchored. States *declare* a profile, and the motor applies it (step 4). Going low is instant. Going back to standing needs an overlap test with the standing capsule; while blocked, `headBlocked = true` and the capsule stays low. The ground state then uses `crouchSpeed`, and jumps are denied. That is how sliding under an obstacle never pops or gets stuck. The visible height change is smoothed by presentation over `slideTransitionTime`.

**Ground probe** (after each move): a downward sphere cast (radius 0.9 × capsule radius) from the bottom sphere's center, length `groundProbeDistance` + radius. `grounded = hit && normal.y ≥ cos(maxWalkableSlope) && velocity.y ≤ groundedMaxUpSpeed`. The velocity check stops a jump's first ticks from reading as grounded. A steeper surface is not ground: the character is airborne, and collide-and-slide carries it down the slope.

**Snap and step.** Only states with `snapToGround` (ground, slide, roll) enable KCC autostep and ground snap. Snap is the body's own downward cast, because KCC's snap ignores a capsule that hovers just above a slope. Snap is also skipped on a tick where `measuredVy > rampLaunchMinSpeed`, so running up and off a ramp launches instead of gluing to the crest.

**Collision response.**
- `project` (default): for each KCC collision normal `n` (pointing out of the obstacle): if `n.y < −0.7` and `v.y > 0` → `v.y = 0` (ceiling bonk). If `|n.y| < 0.7` (wall) → `v −= min(0, v·n)·n`, which removes only the into-wall component, so tangential momentum survives wall scrapes.
- `displacement` (swing): `v = applied / dt`. Constraint and collision effects come out of the actual displacement.

## 6. Locomotion model (`locomotion.ts`, pure, unit-tested)
One function moves horizontal velocity in **speed + direction** form for the ground, air and crouch gaits. Turning uses a lateral-acceleration budget (`turnGrip`), so turns are near-instant at low speed and carve arcs at high speed without losing speed, like grip on a car.

```ts
interface LocoParams {
  maxSpeed: number;          // target speed at full input
  accel: number;             // speed gain toward target (m/s²)
  noInputDecel: number;      // linear brake with no input (ground: groundDecel, air: 0)
  reverseDecel: number;      // linear brake when input points backward (ground: groundDecel, air: airAccel)
  turnGrip: number;          // lateral accel budget (m/s²)
  overspeedFriction: number; // 1/s, exponential bleed of speed above the current target
  reverseAngleDeg: number;
}

locomote(vH, wishDir, wishMag, p, dt) → vH'
  speed = |vH|; target = p.maxSpeed · wishMag
  if wishMag < 0.01:                                   // no input: target is 0
      speed = speed · e^(−p.overspeedFriction·dt)
      speed = max(0, speed − p.noInputDecel·dt)
      return dir(vH) · speed
  if speed < 0.05: return wishDir · min(target, p.accel·dt)      // from rest: instant direction
  angle = angle(dir(vH), wishDir)
  if angle > p.reverseAngleDeg:                        // reversing: brake through zero
      speed −= p.reverseDecel·dt
      return speed > 0 ? dir(vH)·speed : wishDir·min(target, −speed)
  d = rotateToward(dir(vH), wishDir, (p.turnGrip / max(speed, 1))·dt)
  if speed < target: speed = min(target, speed + p.accel·dt)
  else:              speed = target + (speed − target)·e^(−p.overspeedFriction·dt)
  return d · speed
```
Guaranteed properties (tested): it never produces speed above max(previous speed, target); 0 → runSpeed takes runSpeed/accel seconds; turns below 90° keep their speed; overspeed decays with half-life ln2 / overspeedFriction.

## 7. Ground state
- Gait: `crouch` if the profile is low. `profile()` returns low while slideHeld (a Ctrl press too slow to slide, or Ctrl still held after a slide ends), and the motor keeps it low while headBlocked. `sprint` if sprintHeld and wishMag > 0. Otherwise `run`. Max speed is crouchSpeed / sprintSpeed / runSpeed accordingly.
- `accel = speed < runSpeed ? groundAccel : sprintAccel`. Sprint starts snappy, then builds.
- `locomote` with `noInputDecel = reverseDecel = groundDecel`, `turnGrip = groundTurnGrip`, `overspeedFriction = groundFriction`.
- `velocity.y = 0`; KCC snap and step handle slopes and curbs. Keep `measuredVy` for ramp launches.
- Facing rotates toward wishDir (when there is input) at `rotationSpeed` °/s along the shortest arc.
- Ground jump: `v.y = jumpVelocity`, horizontal kept, `jumpCutEligible = true`, emit `jumped`, → air.

## 8. Air state
- Gravity: `g = gravity × (v.y < 0 ? fallGravityMultiplier : (jumpCutEligible && !jumpHeld ? jumpCutGravityMultiplier : 1))`. `jumpCutEligible` is set by ground, slide, coyote and buffered jumps and cleared once v.y ≤ 0. Air jumps are never cut. Clamp `v.y ≥ −maxFallSpeed`.
- Horizontal: `locomote` with `maxSpeed = sprintHeld ? sprintSpeed : runSpeed`, `accel = airAccel`, `noInputDecel = 0`, `reverseDecel = airAccel`, `turnGrip = groundTurnGrip × airControl`, `overspeedFriction = airFriction`. Pushing forward never bleeds momentum. Releasing input lets airFriction drift you to a stop slowly.
- **Facing is locked in the air** (Smash-like). An air jump re-aims it to the camera's horizontal look direction.
- Coyote: armed only when ground was left without a jump. Valid while `timeSinceGrounded ≤ coyoteTime`, and takes priority over air jumps.
- **Air jump (double jump):**
  ```
  facingYaw = yaw(cameraForwardH)                         // face where you look
  flipDir = wishMag > 0 ? wishDir : facingDir
  v.y = airJumpVelocity                                   // set, not added
  if wishMag > 0: vH = lerp(vH, wishDir·|vH|, airJumpRedirect) + wishDir·airJumpBoost
  airJumpsLeft −= 1
  emit airJumped{ flip: front|back|left|right (nearest to flipDir, relative to facing), dir: flipDir }
  ```
  The flip follows the input relative to the look direction: W front flip, S backflip (and the body is driven backward), A/D side flips, diagonals in between, neutral = front flip. The presenter rotates about `up × flipDir`.
- **Air roll** (core state `airRoll`, capability `airRoll`; a Shift tap in the air): a short dodge that also pushes you down.
  ```
  enter: dir = wishMag > 0 ? wishDir : facingDir; facingYaw = yaw(dir)
         vH = dir · max(airRollSpeed, vH·dir)                 // never slows you down
         v.y = min(v.y, −airRollDownSpeed); airRollsLeft −= 1; emit airRolled{ dir }
  update: base gravity only (no multipliers), no air control; exits per §4
  ```
  Profile `standing`, no snap, `project`, pose `airRoll`. `airRollsLeft` refills to `maxAirRolls` wherever air jumps refill (landing, swing attach, wall attach, respawn).
- Landing (postMove): `justLanded` → emit `landed{impactSpeed = −v.y}`, `v.y = 0`, `airJumpsLeft = maxAirJumps`, `airRollsLeft = maxAirRolls`, then the landing branch from the §4 table.
- If jump is pressed with no jumps left, the press stays buffered and fires on landing within `jumpBufferTime`.

## 9. Slide state (profile `low`, snaps)
- **Enter:** `dir = dir(vH)` (facing if nearly still), `speed = |vH|`. If `simTime − lastSlideEnd ≥ slideBoostCooldown`, then `speed = max(speed, min(speed + slideEntryBoost, slideBoostMaxSpeed))`: the boost never lowers speed or pushes past the cap, and the cooldown stops slide-spam speed exploits. Emit `slideStarted`.
- **Update:**
  ```
  a = (0, −gravity, 0); n = ground normal
  aSlope = a − (a·n)·n                                // downhill acceleration along the plane
  speed += dot(horizontal(aSlope), dir) · slideSlopeGravityScale · dt
  speed = max(0, speed − slideFriction·dt)            // Coulomb-style constant decel
  if wishMag > 0 and angle(dir, wishDir) < 150°: dir = rotateToward(dir, wishDir, slideSteering / max(speed, 1) · dt)
  vH = dir·speed; facingYaw = yaw(dir)
  ```
  Downhill slides accelerate and uphill slides die. Friction is read live, so tuning it changes an ongoing slide.
- **Slide jump:** `v.y = slideJumpVelocity`, `vH += dir·slideJumpBoost`, `jumpCutEligible = true`, → air. This is the main momentum-carrying tech.
- **Exit:** see §4. Velocity carries over untouched. Ground's `locomote` then accelerates or bleeds it naturally, so the slide never ends in a dead stop. Emit `slideEnded`.

## 10. Roll state (profile `low`, snaps)
- **Enter:** `dir = wishMag > 0 ? wishDir : facingDir`, `facingYaw = yaw(dir)`, `entry = max(0, dot(vH, dir))`, `peak = max(rollSpeed, entry)`, `duration = rollDuration` (captured: changes apply to the next roll). Emit `rollStarted`.
- **Speed curve:**
  - t < rampTime: `smoothstep(entry → peak)`.
  - After that: `runSpeed + (peak − runSpeed)·e^(−rollFriction·(t − rampTime))`.
  
  The result is a fast burst that decays into run speed, so rolling never looks like a teleport. Steer with `rollSteering / max(speed, 1)`.
- **End:** t ≥ duration → ground with velocity kept; roll cooldown = `rollRecoveryTime`. Jump can cancel the roll after `rollJumpCancel × duration`.
- In the air, a dodge stays buffered (`actionBufferTime`) and rolls on landing: the landing roll.

## 11. Camera (`camera/ThirdPersonCamera.ts`, section `camera`)
- **Look**, per render frame: `yaw −= dx·sens`, `pitch −= dy·sens` (sign flipped by `invertY`), pitch clamped to [pitchMin, pitchMax], optional `lookSmoothing` (0 = raw). Movement uses yaw only.
- **Look turn:** `lookTurn(yaw, pitch, delay, time)` (event `camera:lookTurn`) eases the look to that pose with a smoothstep; mouse input keeps adding on top and pitch stays clamped. With `at`, it puts the crosshair on that live point (shoulder offset allowed for).
- **Pivot target:** interpolated feet + up·`pivotHeight`, blending to `lowPivotHeight` while the profile is low (over `slideTransitionTime`).
- **Follow:** exponential damping toward the target, horizontal `followSharpnessH`, vertical `followSharpnessV` (softer: jumps read big, landings don't jolt). Lag is clamped to `maxLag`.
- **Distance:** `distance + min(maxExtraDistance, speedDistanceGain·max(0, speed − runSpeed))`. Speed pulls the camera back.
- **FOV:** `fovBase + fovSpeedGain·max(0, speed − runSpeed)`, capped at `fovMax`, damped by `fovSharpness`. This is the cheapest strong speed cue.
- **Collision:** sphere cast (`collisionRadius`) from the pivot toward the desired position against `WORLD` (ignoring `CAMERA_IGNORE`). On a hit, the camera moves in to `hit − collisionPadding` immediately. When clear, it recovers at `collisionRecoverSharpness`. Minimum distance 0.6 m.
- **Landing dip:** on `landed`, offset the pivot down by `min(0.35, landingDip·impactSpeed)` and recover in about 0.2 s. Presentation only.

## 12. Parameter reference
Sections are registered per fighter as `<fighterId>.<section>`. "Spidass" = override in `spidass/definition.ts`; "—" = uses the base value. Applies live unless noted. The Spidass column shows the initial values: after a bake, `definition.ts` is authoritative.

**`ground`: General movement**
| Key | Unit | Base | Spidass | Range | Notes |
|---|---|---|---|---|---|
| runSpeed | m/s | 8 | 9 | 2–30 | |
| sprintSpeed | m/s | 13 | 16 | 4–40 | |
| crouchSpeed | m/s | 3.5 | — | 1–8 | low profile on ground |
| groundAccel | m/s² | 60 | 70 | 5–200 | 0 → runSpeed |
| sprintAccel | m/s² | 22 | 25 | 5–150 | runSpeed → sprintSpeed |
| groundDecel | m/s² | 45 | 50 | 5–200 | no input / reversing |
| groundFriction | 1/s | 2.0 | — | 0–10 | bleeds speed above target |
| groundTurnGrip | m/s² | 75 | 90 | 10–300 | turn rate = grip / speed |
| reverseAngle | deg | 150 | — | 90–180 | beyond this, input brakes |
| rotationSpeed | deg/s | 720 | 900 | 90–2000 | facing turn rate |

**`air`: Jumping**
| Key | Unit | Base | Spidass | Range | Notes |
|---|---|---|---|---|---|
| gravity | m/s² | 32 | — | 5–100 | |
| fallGravityMultiplier | × | 1.5 | — | 1–4 | while v.y < 0 |
| jumpCutGravityMultiplier | × | 2.2 | — | 1–5 | rising, jump released |
| maxFallSpeed | m/s | 55 | — | 10–120 | |
| jumpVelocity | m/s | 13 | 15 | 3–40 | apex = v²/2g (Spidass 3.5 m) |
| maxAirJumps | int | 1 | — | 0–3 | next landing |
| airJumpVelocity | m/s | 11 | 13 | 3–40 | set, not added |
| airJumpRedirect | 0–1 | 0.7 | — | 0–1 | how far horizontal momentum re-aims to input |
| airJumpBoost | m/s | 2 | 3 | 0–15 | along input |
| airAccel | m/s² | 28 | — | 0–120 | |
| airControl | 0–1 | 0.55 | — | 0–1 | fraction of ground turn grip |
| airFriction | 1/s | 0.25 | — | 0–5 | bleeds speed above target |
| coyoteTime | s | 0.10 | — | 0–0.3 | |
| jumpBufferTime | s | 0.12 | — | 0–0.4 | |
| flipDuration | s | 0.42 | — | 0.15–1 | visual only |

**`slide`: Sliding**
| Key | Unit | Base | Spidass | Range | Notes |
|---|---|---|---|---|---|
| slideMinEntrySpeed | m/s | 5 | — | 0–15 | below this, Ctrl crouches |
| slideEntryBoost | m/s | 4 | 5 | 0–15 | |
| slideBoostMaxSpeed | m/s | 20 | 22 | 5–50 | |
| slideBoostCooldown | s | 0.8 | — | 0–3 | |
| slideFriction | m/s² | 10 | — | 0–40 | constant decel |
| slideSteering | m/s² | 25 | — | 0–100 | |
| slideMinDuration | s | 0.35 | — | 0–1 | |
| slideMaxDuration | s | 1.4 | — | 0–5 | 0 = unlimited |
| slideExitSpeed | m/s | 4 | — | 0–12 | |
| slideSlopeGravityScale | × | 1.0 | — | 0–3 | |
| slideJumpVelocity | m/s | 12 | 13 | 3–40 | |
| slideJumpBoost | m/s | 2 | — | 0–15 | |
| slideOnLand | bool | true | — | | landing with Ctrl held slides |
| slideTransitionTime | s | 0.12 | — | 0–0.5 | visual + camera only |

**`roll`: Rolling**
| Key | Unit | Base | Spidass | Range | Notes |
|---|---|---|---|---|---|
| rollSpeed | m/s | 12 | 14 | 3–40 | peak |
| rollDuration | s | 0.40 | 0.38 | 0.1–1.5 | next roll |
| rollRampTime | s | 0.05 | — | 0–0.3 | |
| rollFriction | 1/s | 3 | — | 0–20 | decay toward runSpeed |
| rollSteering | m/s² | 15 | — | 0–100 | directional control |
| rollRecoveryTime | s | 0.15 | — | 0–1 | cooldown |
| rollJumpCancel | 0–1 | 0.5 | — | 0–1 | 1 = never |
| airRollSpeed | m/s | 16 | — | 3–50 | air roll burst |
| airRollDownSpeed | m/s | 7 | — | 0–30 | v.y is set to at most −this |
| airRollDuration | s | 0.2 | — | 0.05–0.6 | next roll |
| maxAirRolls | int | 1 | — | 0–3 | refilled with air jumps |

**`collision`: Collision (collapsed by default)**
| Key | Unit | Base | Range | Notes |
|---|---|---|---|---|
| maxWalkableSlope | deg | 50 | 20–75 | KCC climb angle + grounded test |
| stepHeight | m | 0.35 | 0–0.7 | autostep |
| snapDistance | m | 0.3 | 0–0.8 | |
| groundProbeDistance | m | 0.12 | 0.02–0.5 | |
| groundedMaxUpSpeed | m/s | 1.0 | 0–5 | |
| rampLaunchMinSpeed | m/s | 1.0 | 0–5 | |

**`camera`: Camera (common, shared by all fighters)**
| Key | Unit | Default | Range |
|---|---|---|---|
| sensitivity | deg/px | 0.12 | 0.02–0.5 |
| invertY | bool | false | |
| lookSmoothing | 0–1 | 0 | 0–0.9 |
| pitchMin / pitchMax | deg | −55 / 70 | −89–0 / 0–89 |
| distance | m | 5.5 | 2–12 |
| pivotHeight / lowPivotHeight | m | 1.55 / 0.95 | 0.5–3 / 0.3–2 |
| shoulderOffset | m | 0 | −1.5–1.5 |
| followSharpnessH / followSharpnessV | 1/s | 22 / 10 | 1–60 |
| maxLag | m | 2.0 | 0–6 |
| speedDistanceGain | m per m/s | 0.06 | 0–0.3 |
| maxExtraDistance | m | 2.5 | 0–8 |
| fovBase / fovMax | deg | 72 / 92 | 50–100 / 60–120 |
| fovSpeedGain | deg per m/s | 0.5 | 0–2 |
| fovSharpness | 1/s | 6 | 1–30 |
| collisionRadius / collisionPadding | m | 0.25 / 0.1 | 0.05–0.6 / 0–0.5 |
| collisionRecoverSharpness | 1/s | 5 | 0.5–30 |
| landingDip | m per m/s | 0.012 | 0–0.05 |

## 13. Web swing (Spidass, `fighters/spidass/webSwing/`)
An ability module in slot `secondary` (hold RMB). In `init` it registers the tuning section `spidass.webSwing` and the movement state `spidass.webSwing`. It is not a separate controller: the motor's pipeline, collision and interpolation all apply.

**Anchors** are authored points generated by the level (`visual-direction.md` §8), stored in `AnchorRegistry`.

**Selection** (`selectAnchor`, pure; LOS check injected; unit-tested). `o` = rope origin = feet + up·`body.tetherOrigin`:
```
for each anchor a:
  d = a.pos − o; dist = |d|
  reject if dist ∉ [anchorMinDistance, anchorMaxDistance] or (a.pos.y − o.y) < anchorMinHeightAbove
  h = normalize(horizontal(d)); ang = angle(h, cameraForwardH)
  reject if ang > anchorMaxAngle
  score = − weightDistance · |dist − idealDistance| / idealDistance
          − weightAngle · ang / anchorMaxAngle
          + weightVelocity · dot(h, dir(vH)) · min(1, |vH| / runSpeed)
pick the best-scoring candidate that passes LOS (ray o → a.pos; a hit counts as visible if its distance ≥ dist − 0.5); at most 4 raycasts per query
```
The ability runs selection every tick while RMB is held and it isn't attached (holding RMB *before* reaching range attaches as soon as an anchor qualifies), and every 6 ticks otherwise, only to highlight the candidate in debug draw.

**Swing state** (profile `standing`, no snap, `collisionResponse: 'displacement'`, pose `swing`):
```
enter(anchor):
  A = anchor.pos (re-read every tick: anchors may move); L = |o − A|
  Ltarget = clamp(L · tetherLengthFactor, tetherMinLength, tetherMaxLength)
  r = normalize(o − A); vt = v − (v·r)·r
  v += (|vt| > 0.5 ? normalize(vt) : cameraForward ⟂ r) · attachBoost
  if refundAirJumps: airJumpsLeft = maxAirJumps; airRollsLeft = maxAirRolls
  attachPoint = A; emit ability:attached

update(dt):
  L = moveToward(L, Ltarget, reelSpeed·dt)           // the reel lifts you off the ground and starts the arc
  v.y −= swingGravity · dt             // its own gravity, independent of the jump's
  s = wish3D − (wish3D·r)·r;  v += s · swingSteerAccel · dt   // wish ⟂ rope
  v *= e^(−swingDrag·dt);  clamp |v| ≤ maxSwingSpeed
  p = o + v·dt
  if |p − A| > L: p = A + normalize(p − A)·L         // taut rope: position projection (PBD)
  desiredMove = p − o                                  // motor moves by this instead of v·dt
  → after the move, v = applied / dt                   // radial velocity removed, wall hits respected
  if !RMB held: turn vH toward cameraForwardH by releaseAimBlend × the angle between them (speed kept);
                v *= releaseVelocityMultiplier; v.y += releaseUpBoost; → air (cooldown starts)
postMove: grounded continuously ≥ groundDetachTime → ground
exit: attachPoint = null; emit ability:released
```
Three rules make attaching from the ground work: it hops by `groundLiftVelocity`; `Ltarget` is also capped so the arc clears the floor below by `groundClearance`; and after a swing ends on the ground, the button must be pressed again.

The constraint is one-sided: when the player is closer than L (above the anchor, or moving inward), the rope is slack and the player simply falls. Facing follows horizontal velocity. `desiredMove` is passed through `ctx.setDesiredMove()`.

**Tether visual:** a thin stretched cylinder (or camera-facing quad) from `presenter.getSocket('handR')` to the anchor, updated in `present()`. Off-white with a teal emissive tint.

Known simplifications (by design for now): the rope passes through geometry, there is one anchor at a time, anchors are authored points only, and Space does nothing while swinging (release RMB, then double-jump). LMB while swinging zips (`spidass-kit.md` §2). Priority anchors, such as the spider drone, are covered in `spidass-kit.md` §8.

**Feel:** a half-swing takes ≈ π·√(L/g). Short ropes and a strong `swingGravity` keep arcs quick and deliberate. That's why `tetherMaxLength` caps L, however far away the anchor was.

**`webSwing`: Web swinging**
| Key | Unit | Default | Range | Notes |
|---|---|---|---|---|
| anchorMaxDistance | m | 120 | 10–200 | baked in T13 |
| anchorMinDistance | m | 5 | 0–20 | |
| anchorMinHeightAbove | m | 4 | 0–30 | |
| anchorMaxAngle | deg | 75 | 10–180 | from camera forward (horizontal) |
| idealDistance | m | 28 | 5–80 | |
| weightDistance / weightAngle / weightVelocity | — | 1.0 / 1.2 / 0.6 | 0–5 | |
| requireLineOfSight | bool | true | | |
| tetherLengthFactor | × | 0.88 | 0.5–1 | rope target = attach distance × factor |
| tetherMinLength | m | 8 | 2–40 | |
| tetherMaxLength | m | 28 | 8–100 | caps the reeled rope |
| reelSpeed | m/s | 40 | 0–80 | baked in T13 |
| swingGravity | m/s² | 42 | 10–100 | replaced swingGravityScale in T13 |
| swingSteerAccel | m/s² | 20 | 0–60 | |
| swingDrag | 1/s | 0.04 | 0–2 | momentum loss |
| attachBoost | m/s | 4 | 0–20 | |
| maxSwingSpeed | m/s | 48 | 10–120 | |
| releaseVelocityMultiplier | × | 1.08 | 0.5–1.5 | |
| releaseUpBoost | m/s | 4 | 0–20 | |
| releaseAimBlend | 0–1 | 0.35 | 0–1 | the release turns toward the look direction |
| refundAirJumps | bool | true | | on attach |
| reattachCooldown | s | 0.12 | 0–1 | |
| groundDetachTime | s | 0.08 | 0–0.5 | |

Reference numbers: after the T13 bake (air gravity 18, ropes up to ≈ 105 m), a half-swing took ≈ 7.6 s, which is why swinging felt floaty. A 28 m rope with swingGravity 42 gives a half-swing of ≈ 2.6 s and ≈ 34 m/s at the bottom from 60°.

## 14. Verification
Headless sim tests (Rapier-compat in Node, `movement/*.sim.test.ts`, scripted intents) check the physics. Manual checks with the HUD check the feel.

| Check | Expectation |
|---|---|
| Ground jump apex (held) | jumpVelocity² / 2g ± 3% (Spidass 3.52 m, apex at 0.47 s) |
| Tapped jump apex | ≈ jumpVelocity² / (2g × jumpCutGravityMultiplier) (≈ 1.6 m) |
| Run start / stop | 0 → runSpeed in runSpeed/groundAccel (0.13 s); stop < 0.2 s |
| Wall at 45 m/s | capsule never ends a tick overlapping `WORLD`; tangential speed kept |
| Slide under the 1.2 m overhang | stays low while headBlocked, stands on exit, no pop, never stuck |
| Swing rope | `|o − A| ≤ L + 0.02` after every tick |
| Air roll | entry v.y ≤ −airRollDownSpeed; one per airtime; refilled on landing |
| Flip direction | `airJumped.dir` = wishDir (or facing); facing = camera yaw |
| Frame-rate independence | the same scripted input gives identical positions at fpsCap 30 and uncapped (fixed step ⇒ exact) |
| Feel (manual) | slide ≈ 15–20 m from sprint; roll ≈ 4–5 m; release-from-swing flows into a flip; no state ever zeroes speed unexpectedly |
