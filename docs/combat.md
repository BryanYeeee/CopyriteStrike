# Combat foundation

Shared by every fighter; Spidass's moves (`spidass-kit.md`) are built on it. The model is platform-fighter style: hits add **percent**, and the higher the percent, the faster and further a hit launches.

## 1. Scope
The local fighter and practice dummies implement `Combatant`. Actor IDs identify runtime combatants, while fighter definition IDs identify the selected kit and its tuning. Two distinct actors with the same explicit team ID are allies. The local arena supports percent damage, knockback, hitstun, hitstop, projectiles, timed effects, team support, and temporary cover. Solo players can select Crawlers or the [Colosseum Horde](arena-horde.md). Stocks, match flow and PvP remain outside its scope.

## 2. Files
```
combat/
  types.ts         HitSpec, Combatant, CombatHit, AimResult
  knockback.ts     pure: launchSpeed, launchVelocity, hitstun, hitstop (+ tests)
  hitTests.ts      pure: ray/segment vs capsule, point–capsule distance, cone angle (+ tests)
  CombatWorld.ts   combatant registry, queries, dealHit
  Projectiles.ts   pooled sim projectiles and their kinds
  aim.ts           crosshair ray → AimResult
  tuning.ts        the `combat` common section
  dummy/           TrainingDummy.ts (sim), DummyPresenter.ts (render)
  enemies/         Crawler squad and instanced Colosseum Horde
vfx/               ProjectileView, WebSplats, HitSparks, LightningBeam, Shockwave, ExplosionFlash (render, read-only)
ui/                the game HUD (gui.md)
```
Tick order is queued collider edits → timed effects → fighter (intents → aim → abilities → motor) → training actors → projectiles. All of it is sim: fixed step, sim time only, no `Math.random`, no allocation after init.

## 3. Types
```ts
interface HitSpec {
  damage: number;            // percent added
  baseKnockback: number;     // m/s at 0 %
  knockbackGrowth: number;   // m/s scale per 100 % (see §4)
  launchAngle: number;       // degrees above horizontal
  fixedLaunch?: number;      // m/s; > 0 replaces the formula (yanks)
  stun?: number;             // s added to hitstun
  effect?: 'electric';       // presentation flag
  sparkColor?: number;       // overrides the hit sparks' colour
  landing?: 'stick' | 'bounce'; // next ground contact: stop dead, or rebound once
}

interface Combatant {
  readonly id: string;
  readonly displayName: string;
  readonly position: Vector3;     // feet
  readonly velocity: Vector3;
  readonly radius: number;
  readonly height: number;
  readonly weight: number;        // 100 = standard
  percent: number;
  /** Set each tick by whoever holds it (enemy tether); null when free. */
  tether: { point: Vector3; length: number; holdDrag: number } | null;
  launch(velocity: Vector3, hitstun: number, hitstop: number, effect?: string): void;
}
```
An ability fills a preallocated `HitSpec` from its live tuning at hit time. It never caches the values.

A `'bounce'` launch that meets the floor falling at `bounceMinSpeed` or more rebounds at `max(fall · bounceKeep, bounceMinUp)`, keeping its horizontal speed. It applies to the next contact only; a fighter who recovers from hitstun first loses it.

**Curse** (`applyEffect` kind `'curse'`, F&J's night sword): the magnitude is a stack count. Each interval it deals `stacks · curseDamage` %, and every hit on the target launches `1 + stacks · curseKnockback` times faster, whoever deals it, except a `fixedLaunch`. The source caps the stacks. The victim's card shows `CURSED`.

## 4. Knockback (`knockback.ts`, pure, tested)
```
P       = target.percent after this hit's damage is added (capped at 999)
speed   = knockbackScale · (baseKnockback + knockbackGrowth · P/100 · (0.6 + damage/25)) · 200/(100 + weight)
          (fixedLaunch > 0 → speed = fixedLaunch)
v       = (dirH·cos(angle) + up·sin(angle)) · speed      // replaces the target's velocity
hitstun = speed · hitstunPerSpeed + stun
hitstop = hitstopBase + damage · hitstopPerDamage          // the target freezes in place for this long
```
`dirH` is the horizontal hit direction. If that is zero, use away from the source, then the target's facing.
**Tests:** speed rises with P and with damage, falls with weight, equals `base·200/(100+weight)·scale` when growth is 0, and `fixedLaunch` overrides. An angle of 90° launches straight up.
**Reference** (dummy, weight 100): the drop kick (12 %, base 9, growth 20) launches at 12 m/s from 0 %, 31 m/s from ≈100 % and 52 m/s from ≈200 %.

## 5. CombatWorld
```ts
add(c: Combatant): void;  remove(c): void;  readonly all: readonly Combatant[];
raycast(origin, dir, maxDist, ignoreId, out: CombatHit): boolean       // combatant capsules only
sweep(p0, p1, radius, ignoreId, out: CombatHit): boolean               // moving sphere, for projectiles
findInCone(origin, dir, maxAngleDeg, maxDist, ignoreId, visible: (c) => boolean): Combatant | null   // smallest angle wins
forEachInRadius(center, radius, ignoreId, fn: (c, distance) => void): void
dealHit(target, spec, dir, source: string, ability: string, at: Vector3): void
```
A `shielded` target takes nothing: `dealHit` only calls its `blocked(at)`. An `immovable` one can't be carried. Both are for Rattlesnake Jake (`rattlesnake-jake.md`).

`dealHit` adds damage, computes the launch (§4), calls `target.launch` and emits `combat:hit`. `CombatHit` is `{ combatant, distance, point }`. Combatant queries ignore the level. Callers that need blocking also `physics.raycast` against `SOLIDS` and take the nearer hit.

## 6. Aim (`aim.ts`)
`InputFrame.cameraPosition` is sampled from the render camera at each tick, like yaw and pitch, so the sim's aim ray is exactly the crosshair ray.
```
o = frame.cameraPosition; d = intents.cameraForward
t0 = max(0, (chest − o)·d)                 // start level with the player; nothing behind them counts
hit = nearer of physics.raycast(o + d·t0, d, aimRange, FOOTING) and combat.raycast(same, ignore self)
AimResult { origin: o + d·t0, dir: d, point, distance, target: Combatant | null }   // miss: point = o + d·(t0 + aimRange)
```
The Fighter computes it once per tick, before its abilities, into `ctx.aim`. Shots leave from a sim hand point (`spidass-kit.md` §1) and travel toward `aim.point`.

## 7. Projectiles (`Projectiles.ts`)
A fixed pool of 256 that allocates nothing after init. When the pool is full, the oldest projectile is recycled.
```ts
interface ProjectileKind {
  id: string;
  radius: number;
  straightTime: number;     // s of flight with no gravity
  gravity: number;          // m/s² after that
  lifetime: number;         // s
  hit: HitSpec | null;
  splat: boolean;           // leaves a web splat on the world
  onImpact?(p: Projectile, point: Vector3, normal: Vector3 | null, target: Combatant | null): void;
  onExpire?(p: Projectile): void;
}
spawn(kind, origin, velocity, ownerId): Projectile | null
```
Kinds read live tuning through getters and never copy it.
Each tick:
1. `age += dt`. Once past `straightTime`, apply `v.y −= gravity·dt`.
2. Sweep `prev → next` against the world (`physics.raycast`, length + radius, `FOOTING`) and against combatants (`combat.sweep`, ignoring the owner).
3. The nearer hit wins. A combatant hit calls `dealHit` with the projectile's velocity as the direction. A world hit emits `combat:impact`. Either way, `onImpact` runs and the projectile is freed.
4. When the lifetime ends, `onExpire` runs and the projectile is freed.

Each projectile keeps its previous and current positions for render interpolation. Spreads and shards use fixed angle patterns.

## 8. Training dummy (`combat/dummy/`)
**Sim (`TrainingDummy.ts`):** a `Combatant` on a `CharacterBody` capsule (radius 0.4, height 1.9) that doesn't collide with players.
- Its spawn comes from new level data, `trainingDummy: { position, yawDeg }`, on the avenue about 14 m in front of the player spawn.
- Weight, gravity and friction come from the `combat` section.
```
tick(dt):
  if hitstop > 0: hitstop −= dt; return                  // frozen: hit feel
  hitstun = max(0, hitstun − dt)
  airborne or hitstun > 0: v.y −= dummyGravity·dt; vH *= e^(−launchDrag·dt)
  grounded, v.y ≤ 0, hitstun = 0: v.y = 0; vH = moveToward(vH, 0, dummyGroundFriction·dt)
  tether set: v *= e^(−tether.holdDrag·dt)              // the holder writes its live value each tick
  move by v·dt (snap only when grounded and out of hitstun)
  tether set and |chest − point| > length: pull back onto the sphere, remove the outward velocity
  contacts during hitstun: reflect v off walls and ground by dummyBounce (it tumbles off buildings)
  below KILL_HEIGHT → reset()
reset(): percent 0, spawn position and yaw, v = 0, timers 0, tether null; emit combat:reset
```

**Reset and debug:**
- `P` (`training.resetDummy`) and a panel button both call `reset()`.
- The `combat` section also gets two debug buttons for testing without abilities: "Hit dummy" (10 %, base 8, growth 15, 40°, away from the player) and "Set dummy to 100 %".

**Presenter (`DummyPresenter.ts`):** an original practice dummy. It has a padded sand-coloured canvas body with orange tape bands, a round head with a dark face ring, and stubby limbs.
- Idle: it turns to face the player.
- In hitstun: it tumbles, spinning about an axis perpendicular to its velocity at a rate proportional to speed.
- Hit flash: white for 80 ms. Landing: squash.
- `effect: 'electric'`: cyan emissive flicker, jitter, and two small arcs crawling over the body for the stun time.
- Socket `chest`.

## 9. Game HUD
The in-play HUD is specified in `gui.md`. Combat feeds it through `combat:hit` / `combat:reset`, `Fighter.percent`, the dummy's percent and `aim.target`. `percentColor` (pure, tested) runs white at 0 %, yellow at 50 %, orange at 100 %, red at 150 % and dark red from 200 %.

## 10. VFX (`vfx/`, render only)
- `ProjectileView`: one `InstancedMesh` per kind, interpolated and stretched along velocity.
- `WebSplats`: 64 instanced decals aligned to the hit normal, fading over 4 s.
- `HitSparks`: an additive burst at each `combat:hit`.
- `LightningBeam`, `Shockwave`, `ExplosionFlash`: see `spidass-kit.md`. Jagged lines share `bolt.ts`.

Colours come from `render/atmosphere.ts` `PALETTE`; add `web`, `electric` and `spark` there. Presentation may use `Math.random`.

**Budget for all of combat:** at most 15 extra draw calls, no new lights, no post-processing.

**Camera shake on hits:** `camera.hitShakePerDamage` (0.02 m per %), capped at `camera.hitShakeMax` (0.35 m), decaying over 0.2 s. Hits on Gnashers are left out (`gnashers.md` §5).

Events: `architecture.md` §6.

## 11. `combat` section (common)
| Key | Unit | Default | Range |
|---|---|---|---|
| knockbackScale | × | 1 | 0–3 |
| hitstunPerSpeed | s per m/s | 0.02 | 0–0.06 |
| hitstopBase | s | 0.03 | 0–0.2 |
| hitstopPerDamage | s per % | 0.004 | 0–0.02 |
| launchDrag | 1/s | 0.8 | 0–5 |
| bounceKeep | × | 0.8 | 0–1.2 |
| bounceMinSpeed | m/s | 5 | 0–40 |
| bounceMinUp | m/s | 13 | 0–40 |
| curseDamage | % per stack | 0.25 | 0–3 |
| curseKnockback | × per stack | 0.06 | 0–0.5 |
| aimRange | m | 150 | 20–400 |
| dummyWeight | — | 100 | 50–200 |
| dummyGravity | m/s² | 30 | 5–80 |
| dummyGroundFriction | m/s² | 25 | 0–100 |
| dummyBounce | 0–1 | 0.35 | 0–1 |
| showDamagePopups | bool | true | |

Add to `camera`: `hitShakePerDamage` (m per %, 0.02, 0–0.1) and `hitShakeMax` (m, 0.35, 0–1).


## 4V4T4R interactions

The moves and their values are in `characters/4v4t4r.md`; live defaults are in each element's `tuning.ts`.

- Burn and slow come from her fire and water moves. Bloodbend roots and lifts its target, then can slam an airborne one.
- Walls are solid to players and projectiles, have health, and are breakable. Fire shots and lightning detonate them into flaming rocks.
- Waves and ice are surfaces as much as hits: ice is a ramp with low friction.
- Smoke is a sight blocker (`CombatWorld.addSightBlocker`) that never blocks its owner; she still sees enemies in it.
- Armour landings and the fire dive hit in a radius that grows with the fall.
- The Avatar State's three streams use the shared projectile pool. Its closing burst pushes without damage.

## M-Man interactions

The moves and their values are in `characters/m-man.md`.

- **Floor bounce:** his punches launch with `landing: 'bounce'`: the next hard ground contact rebounds once (`bounceKeep`, `bounceMinSpeed`, `bounceMinUp`).
- **Reel follow:** `Reel.follow` pins a carried or raised combatant to its point every tick with collide-and-slide, copying the holder's `velocity`. Only the owner clears it.
- Aimed hits set `launchAngle` from the hit direction's pitch, so a downward punch or spike sends them down.
- Music Man's pulses use a near-zero `fixedLaunch` plus stun, which stops a target where it is.
- A training enemy can be heavier through its own weight override (the big dummy, weight 180). F8 spawns or clears the enemies, which start cleared.

## F&J interactions

The moves and their values are in `characters/f-and-j.md`.

- **Two strikers, one combatant:** both bodies hit as the player's combatant, each with its own origin and arc. Only the leader has a capsule and can be hit.
- **Set-ups:** a big attack deals its hit, then a `Reel` puts the target on an exact spot, stunned, so it works at any percent. Until the stun ends the same pair's strokes only use `damagePercent`; the next pair's first stroke hits normally.
- **Curse** (§3) comes from the night sword and works for hits by anyone.
- A pinned or carried target drops from rest when it is let go, never with its old speed.
- Reels aren't synchronised in shared lobbies.
