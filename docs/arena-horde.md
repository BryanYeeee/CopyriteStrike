# Colosseum Horde

The solo Colosseum defaults to **Horde → 3,250 (mixed sizes)**. All four sizes chase the same fighter at once.

| Scale | Enemies | Height | Collision radius |
| --- | ---: | ---: | ---: |
| 1× | 2,000 | 1.86 m | 0.34 m |
| 2× | 1,000 | 3.72 m | 0.68 m |
| 5× | 200 | 9.30 m | 1.70 m |
| 10× | 50 | 18.60 m | 3.40 m |

The previous **5,000 (2× size)** preset remains available. The other counts use regular 1.86 m mannequins. Pick a different count, Practice, or the three Crawlers on the fighter selection screen. Saved settings take precedence. Counts from 25,000 up are stress tests and may make the game unresponsive on slower machines.

- **F8** toggles the selected enemy group. **P** resets the practice targets and enemies. **F4** also respawns the player.
- **Esc** returns to fighter selection. **F1 → Combat** adjusts the count, pursuit speed, leap chance, punch damage and time between attacks. Changing the count restarts the horde.
- The clock shows the simulated population. **F2** shows the frame rate. Browser settings are saved locally.

## Simulation

The horde is local to the Colosseum. The urban training map and shared practice sessions keep their existing enemy handling. The mannequin is a combat capsule with percentage damage, knockback and effects. No individual Rapier body or scene graph is allocated per mannequin. Practice enemies remain in the match after hits. A red flash signals a punch windup. Punches check distance, direction and sight at impact. A group cooldown spaces out attacks. Dodges are lateral moves and jumps can close the gap.

All agents integrate motion at the game's 60 Hz simulation rate. Mixed hordes spawn the largest bodies first, then smaller bodies fill the gaps. Each size has a spatial grid. Every enemy checks nearby cells in all active grids using the combined spacing of each pair. Movement follows the floor, gate openings and column bases. Static bounds are approximate, especially near corners and roofs. Attacks use physics queries for cover. Dynamic obstacles do not participate in crowd pathfinding.

Each enemy's scale determines its spacing, melee range and detail distances. Multiply the 1× distances by five or ten for the largest enemies. Pursuit speed, damage and knockback settings stay the same.

| 2× distance | 1× distance | Mesh triangles | Steering frequency |
| --- | --- | ---: | ---: |
| Under 12 m | Under 6 m | 1,634 | 60 Hz |
| 12–32 m | 6–16 m | 738 | 30 Hz |
| 32–72 m | 16–36 m | 130 | 15 Hz |
| 72–150 m | 36–75 m | 48 | 7.5 Hz |
| 150 m and above | 75 m and above | 24 | 3.75 Hz |

The renderer uses camera distance and the simulation uses player distance. The renderer interpolates positions, removes offscreen enemies and protects the view of the fighter. Each of the five mesh levels draws all sizes together using a scale per instance. The most distant level merges the arms with the torso. Damage popups reuse eight slots and flush once per frame so large area attacks do not start hundreds of animations.

## Performance checks

Run `npm run check` for the simulation and geometry tests, then `npm run build` for the production bundle. To compare counts, use the same viewport and graphics settings for each fighter. Reset with F4 and P between runs. Allow four seconds to warm up, then compare frame intervals while attacking at the gate and while strafing on the sand. Include area attacks in the comparison. A short run with stationary enemies can significantly overstate the usable count.

## M2 measurements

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
