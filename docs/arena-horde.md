# Colosseum Horde

The solo Colosseum starts with no enemies. Spawn them one at a time, or press **F8** for the full **Horde → 1,250 (mixed sizes)**, of which up to 375 can pursue the fighter at once.

| Key | Spawns |
| --- | --- |
| **8** | small: a 2× staff guard (hooded and unhooded in turn) |
| **9** | medium: a 5× Legion unit (cycles through the three designs) |
| **0** | big: a 10× armored giant |

A spawned enemy appears on open sand ahead of the camera, 12 m away by default (**F1 → Combat → Enemy spawn distance**). From the gate tunnel that is the near edge of the arena. It pursues at once and ignores the pursuit zones below. Up to 50 of each size can be alive at a time. **P**, **F4** or switching the horde on or off clears them. The keys work alongside the horde.

The horde:

| Scale | Enemies | Height | Collision radius | HP |
| --- | ---: | ---: | ---: | ---: |
| 2× | 1,000 | 3.72 m | 0.68 m | 3 |
| 5× | 200 | 8.00 m | 1.70 m | 18 |
| 10× | 50 | 18.60 m | 3.40 m | 120 |

The **5,000 (2× size)** preset uses the same staff guards as the mixed horde. The other counts use regular 1.86 m mannequins. Pick a different count, Practice, or the three Crawlers on the fighter selection screen. The count is saved, but every page load starts empty. Counts from 25,000 up are stress tests and may make the game unresponsive on slower machines.

- **F8** toggles the selected enemy group. **P** resets the practice targets and the horde, and clears spawned enemies. **F4** also respawns the player.
- **Esc** pauses the match. **Tab** opens the fighter wheel. **F1 → Combat** adjusts the count, pursuit speed, leap chance, punch damage and time between attacks. Changing the count restarts the horde.
- The clock shows your zone and remaining enemies. It reads **Arena clear** after the last kill. **F2** shows the frame rate. Browser settings are saved locally.

Hits and burn ticks count toward a kill after damage boosts and shields. For example, six damage per hit takes down a guard in one hit, a Legion unit in three and a giant in twenty. The usual damage popup reads **KO** on the final blow. Enemies disappear immediately and stay dead across zone changes until a reset. The 1× stress-test mannequins and practice dummies remain persistent.

## Pursuit zones

Dashed lines on the sand divide the oval into ten equal-area sectors. Zone 01 contains the spawn gate, Zone 02 is to the right as you enter, and Zone 10 is to the left. The opposite gate is in Zone 06.

Every sector starts with 100 staff guards (50 of each design), 20 Legion units (10 Generals, 5 Wardens and 5 Reavers) and 5 giants. Single-size presets also split evenly across the ten sectors.

In each active mixed sector, 50 enemies pursue immediately and 75 patrol short routes between their posts and a nearby point. Both groups include all three sizes. Patrols join when the fighter gets within 36–52 m of their posts and disengage 16 m beyond that range. This keeps guards on the sand when the fighter draws a crowd into the gate. Each sector places a lead giant on the approach. Single-size presets continue to send everyone in the three active sectors.

An enemy can chase and attack in its original sector and the two sectors that share a side with it. For example, moving from Zone 01 to Zone 02 activates Zone 03 and sends Zone 10 back to its posts. This cancels pending attacks. Crossing a boundary never changes an enemy's home. Knockback and tethers can still carry enemies outside their territory. They walk back when released.

## Simulation

The mixed horde has 500 hooded and 500 unhooded staff guards. Each guard attack has a 50% chance of starting with a 0.4-second charge and a 0.6-second jump toward the fighter. Watch for the glowing staff and sidestep the takeoff line. The guard performs an overhead strike after landing. The other attacks start directly with the overhead strike. Both variants use the same 0.28-second windup, 0.22-second downswing and 0.36-second recovery. Only the downswing deals damage, at most once, using the punch damage setting. The staff's animated axis is checked against the player capsule and cover.

The 200 Legion units at 5× size include 100 sword-wielding Legion Generals, 50 Flame Wardens with axes and 50 Azure Reavers with clawed gauntlets. Their shorter, broader build measures 8 m to the helmet. Horns, crests and shoulder spikes extend above the combat capsule. The weapons animate through the existing 0.42-second windup and 0.24-second recovery. All three use the same melee hit check and damage at impact. The fire in the Warden’s free hand is decorative. They retain jumps, dodges and circling. The leap chance slider applies to these attackers. Staff guards roll separately for their charged jump.

The 50 armored giants stay on foot. When a giant gets about nine metres from the fighter, it plants both boots and crouches for 0.7 seconds. Its arms light up before a 0.55-second sweep across the ground, followed by 0.65 seconds of recovery. Jump over the arm, move behind the giant or interrupt it. The sweep traces the animated palm and wrist against the fighter's capsule, checks cover, and can hit once per attack. It uses the same damage setting as a punch and pushes in the direction the arm travels. Player attacks can still launch a giant.

The horde is local to the Colosseum. The urban training map and shared practice sessions keep their existing enemy handling. The mannequin is a combat capsule with percentage damage, knockback and effects. No individual Rapier body or scene graph is allocated per mannequin. Practice enemies remain in the match after hits. A red flash signals a punch windup. Punches check distance, direction and sight at impact. A group cooldown spaces out attacks. Dodges are lateral moves and jumps can close the gap.

Moving agents integrate motion at the game's 60 Hz simulation rate. Patrols steer at 15 Hz. Enemies at inactive posts skip steering and movement. Mixed hordes spawn the largest bodies first, then smaller bodies fill the gaps. Each size has a spatial grid. Each steering update checks nearby cells in all active grids using the combined spacing of each pair. Movement follows the floor, gate openings and column bases. Static bounds are approximate, especially near corners and roofs. Attacks use physics queries for cover. Dynamic obstacles do not participate in crowd pathfinding.

Each enemy's scale determines its spacing and steering distances. Multiply the 1× distances by five or ten for the largest enemies. The mesh triangle counts below apply to the regular mannequins. Each guard design has five instanced mesh levels, with transitions at 10, 18, 38 and 72 metres from the camera. Each Legion design has four instanced mesh levels with transitions at 22, 34 and 62 metres. The giants use eight instanced sets of armor parts, animated with the same joint transforms as the sweep hit test.

| 2× distance | 1× distance | Mesh triangles | Steering frequency |
| --- | --- | ---: | ---: |
| Under 12 m | Under 6 m | 1,634 | 60 Hz |
| 12–32 m | 6–16 m | 738 | 30 Hz |
| 32–72 m | 16–36 m | 130 | 15 Hz |
| 72–150 m | 36–75 m | 48 | 7.5 Hz |
| 150 m and above | 75 m and above | 24 | 3.75 Hz |

The renderer uses camera distance and the simulation uses player distance. The renderer interpolates positions, removes offscreen enemies and protects the view of the fighter. Each visible design and level of detail uses a shared mesh with per-instance pose data. The most distant level merges the arms with the torso. Horde enemies cast no individual ground shadows. The player and arena keep their existing shadows. Damage popups reuse eight slots and flush once per frame so large area attacks do not start hundreds of animations.

## Performance checks

Run `npm run check` for the simulation and geometry tests, then `npm run build` for the production bundle. To compare counts, use the same viewport and graphics settings for each fighter. Reset with F4 and P between runs. Allow four seconds to warm up, then compare frame intervals while attacking at the gate and while strafing on the sand. Include area attacks in the comparison. A short run with stationary enemies can significantly overstate the usable count.

## M2 measurements

### Zone transitions with rendering culling

The Colosseum runs locally and does not use the practice lobby. The camera already rejected offscreen horde members. Large stonework batches and the spectators now occupy separate arcs so the camera can also skip offscreen sections of the arena. Opaque geometry writes depth before the sky is shaded. Distant sun shadows use a single filtered lookup, spectator cards use simpler lighting, and sand outside each contact shadow skips its remaining calculations.

The 1,250-enemy test used 4V4T4R in headless Chrome on the M2 with ANGLE Metal, a 1920 × 1080 drawing buffer and a fresh profile with Energy Saver disabled. A blank WebGL page otherwise ran at 30 Hz during this test. A test-only build exposed the fighter motor to teleport between sectors every two seconds while strafing and attacking after a four-second warmup.

| 20-second trace | FPS | p99 ms | Intervals over 20 ms | Median triangles | Median draw calls |
| --- | ---: | ---: | ---: | ---: | ---: |
| Patrol checkpoint 41a1b6a | 51.30 | 33.4 | 164 | 530,240 | 44 |
| Shading changes | 59.95 | 16.8 | 1 | 529,782 | 45 |
| Shading and spatial culling | 60.00 | 16.8 | 0 | 414,404 | 75 |

The checkpoint had a median of four outstanding GPU fences while CPU submission took 2.1 ms. CPU times were similar in the first 200 ms after a crossing and between crossings. The combined changes brought the median queue to zero. A 60-second repeat with 30 zone changes recorded 3,600 intervals at 60 FPS with a 16.8 ms p99 and none over 20 ms. These are browser frame timings. Power mode and competing GPU load can still affect results.

In a separate five-fighter test in one tab, each fighter crossed all ten zones in 20 seconds. Fixed resolution averaged 53.50–60.00 FPS. With adaptive resolution enabled the range was 59.95–60.00 FPS, with one interval over 20 ms across all five runs. Spidass used internal widths from 1,536 to 1,920 pixels. The other four stayed at 1,920. These tests preceded the addition of enemy health.

After adding enemy health, the five-fighter repeat ran at 60.00 FPS per fighter with a 16.8 ms p99, no intervals over 20 ms and full 1920 × 1080 internal resolution throughout. Each fighter started with a fresh horde of 1,250. Spidass defeated 25, J Christ 39, George Pig 187, M-Man 11 and 4V4T4R 5. The scripted route and attack timing were identical across fighters. These counts describe the workload and depend on where the attacks landed.

### Local patrols before rendering culling

At the gate, the 1,250-enemy production build averaged 59.63 FPS for Spidass, 58.88 for J Christ, 60.00 for George Pig, 55.38 for 4V4T4R and 55.50 for M-Man. These were eight-second 1080p combat samples in one Chrome tab on the M2 with a four-second warmup per fighter.

The 20-second 4V4T4R teleport lap described below averaged 46.80 FPS. Two trial laps with individual enemy shadows averaged 44.54 and 42.95 FPS. A same-session control with the previous zones and no patrols averaged 48.40 FPS. Frame times varied even without the new shadows. These measurements do not demonstrate a stable 60 FPS.

To check coverage, wait at the entrance for ten seconds, then move down the middle past the first two rows of columns. In a scripted check at x = 0 and z = 64, there were 50 enemies within 50 m of the fighter after adding patrols, up from zero before.

### Ten pursuit zones before patrols

The 1,250 mixed preset keeps all enemies in play and limits pursuit to 375. Two runs used the same 1920 × 1080 production build in headless Chrome with ANGLE Metal on Apple M2. Each run switched fighters in one tab in the order below. Each fighter sprinted for 2.25 seconds during a four-second warmup, then strafed and used primary attacks for eight measured seconds.

| Fighter | First run FPS | Repeat FPS | First run p99 ms | Repeat p99 ms |
| --- | ---: | ---: | ---: | ---: |
| Spidass | 59.88 | 60.00 | 16.8 | 16.8 |
| J Christ | 60.00 | 60.00 | 16.8 | 16.8 |
| George Pig | 58.00 | 60.00 | 49.9 | 16.8 |
| 4V4T4R | 52.75 | 60.00 | 33.5 | 16.8 |
| M-Man | 60.00 | 60.00 | 16.8 | 16.8 |

The first run had 64 frame intervals above 20 ms out of 2,325. The repeat had none out of 2,400. The repeat matched the pre-zone benchmark below.

A separate test build exposed the fighter motor to the benchmark. It teleported 4V4T4R to the next sector every two seconds while strafing and attacking for 20 seconds. The HUD registered all ten zones on both laps. The first lap averaged 49.90 FPS with a 66.7 ms p99 and 134 intervals over 20 ms. The repeat averaged 60.00 FPS with a 16.8 ms p99 and no intervals over 20 ms. The variation between runs remains unexplained. These short browser timing samples cannot establish a sustained 60 FPS guarantee.

### After the 4V4T4R effect cleanup

The production build averaged 60 FPS for Spidass, J Christ, George Pig, 4V4T4R and M-Man in that order in one tab, with the full 1,250 enemies. Each fighter had a four-second warmup and eight seconds of strafing and primary attacks at 1920 × 1080 in headless Chrome on the M2. The 99th percentile was 16.8 ms for each fighter. None of 2,400 measured intervals exceeded 20 ms.

Before the fix, 4V4T4R kept 20 empty effect batches visible to the renderer and marked their matrix buffers for upload on idle frames. Three geometries remained allocated after each round trip from Spidass to 4V4T4R and back. In a trace of the slow runs, the GPU had several frames of work pending. The slowdown also occurred when selecting 4V4T4R first. The fighter order alone did not predict it.

For a short regression check, alternate Spidass and 4V4T4R for three round trips without reloading. Check the renderer’s geometry count after returning to Spidass. After cleanup it stayed at 54 across the three returns, compared with 57, 60 and 63 before. Both the patched run and one unpatched control reached 60 FPS throughout this short test. Frame rate alone can miss a resource leak.

### Before the 4V4T4R effect cleanup

The 1,250-enemy horde averaged 57.63–59.63 FPS across the five fighters in fresh tabs at 1920 × 1080 in headless Chrome on the Apple M2. The test allowed four seconds of warmup before measuring eight seconds of strafing and primary attacks. The 95th percentile was 16.8 ms for all five fighters. Of 2,336 measured frame intervals, 52 exceeded 20 ms.

| Fighter | Fresh tab FPS | After selecting fighters in the same tab, FPS |
| --- | ---: | ---: |
| Spidass | 58.13 | 60.00 |
| J Christ | 58.00 | 59.13 |
| George Pig | 58.63 | 59.75 |
| 4V4T4R | 59.63 | 40.00 |
| M-Man | 57.63 | 60.00 |

The shared-tab run used the order above. In a separate run with only 4V4T4R, the average was 60 FPS. The cause of the slower run is unconfirmed. These short browser timing measurements do not establish a stable 60 FPS.

### Before the Legion update

With the staff guards, the 1,250-enemy preset averaged 58.75 FPS for Spidass, 59.75 FPS for George Pig and 60 FPS each for J Christ, 4V4T4R and M-Man in the final 1080p headless Chrome sweep. Each run used four seconds of warmup and eight measured seconds of strafing and attacks. Seven of the 2,388 intervals exceeded 20 ms. Earlier builds varied, including a 52.9 FPS run for 4V4T4R before the switch to indexed guard meshes. The previous 5,000-enemy results below predate staff guards.

### Before the staff guard update

The **1,250 mixed** preset with 50 armored giants averaged 60 FPS for each fighter at 1920 × 1080 in headless Chrome on the Apple M2. Each run used four seconds of warmup and eight seconds of strafing and primary attacks. The 99th percentile was 16.8 ms for each fighter. None of the 2,400 measured frame intervals exceeded 20 ms. These short runs measure browser frame timing and exclude display presentation.

### Earlier mixed preset with 2,000 normal-sized enemies

The **3,250 mixed** preset averaged 60 FPS with each of the five fighters at 1920 × 1080 in headless Chrome on the Apple M2. Each run used the movement sequence below with a four-second warmup and ten measured seconds. A 30-second repeat with J Christ also averaged 60 FPS. Across those six runs, the 99th percentile was 16.8 ms and none of the 4,800 frame intervals exceeded 20 ms.

One separate seven-second 1080p test of the same build averaged 59.86 FPS with one interval over 20 ms. During earlier tests with higher system load, even Practice without a horde dipped to 57.67 FPS. These measurements reflect browser frame timing under the test conditions.

### Earlier 2× benchmark

All five fighters averaged 60 FPS in the 5,000-enemy 2× benchmark at 1080p in headless Chrome on the M2. The test used the movement sequence below with eight measured seconds per fighter. J Christ also held 60 FPS in a 20-second repeat.

### Earlier 1× benchmarks

The highest tested count to reach about 60 FPS across all five fighters in one sweep was **7,500**. A repeat with J Christ dropped to 56.09 FPS. Start with **5,000** for more headroom. These measurements used the production build with a 1920 × 1080 drawing buffer, default daytime settings, and headless Chrome using the Apple M2 GPU through ANGLE Metal. Each test controlled one fighter against the full simulated horde. Only the camera's visible subset was drawn.

The moving test sprinted forward for 2.25 seconds, allowed a total of four seconds for warmup, then alternated strafing direction every 1.5 seconds and held the primary attack for 0.73 seconds out of every 1.1 seconds. Measurements cover 12 seconds of browser animation frame intervals per fighter. A late interval exceeded 20 ms.

| Fighter | 5,000 enemies | 7,500 enemies | 10,000 enemies |
| --- | ---: | ---: | ---: |
| Spidass | 60.00 | 60.00 | 57.34 |
| J Christ | 59.92 | 60.00 / 56.09 | 28.33 / 44.92 |
| George Pig | 60.00 | 59.84 | 59.50 |
| 4V4T4R | 60.00 | 60.00 | 51.50 |
| M-Man | 60.00 | 60.00 | 55.59 |

Values are average FPS. Two values indicate an initial run and an independent repeat with the same fighter. J Christ was tested again after the first 10,000-enemy run showed a large slowdown. A separate nine-second attack test at the entrance recorded 60 FPS with all five at 7,500. Runs varied, including one dip to 52.11 FPS at 5,000 with 4V4T4R. These short tests measure browser frame cadence. They exclude extended sessions, every possible ability combination and actual display presentation. Use the FPS overlay to check the current match.
