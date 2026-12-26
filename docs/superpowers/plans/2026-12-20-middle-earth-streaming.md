# Middle-earth exploration prototype implementation plan

**Implementation update** — The follow-up request replaced the placeholder and standalone exploration UI with the existing fighter system. `src/core/Game.ts` runs both modes. `src/world/exploration/approach.ts` handles the streamed world, and the beacon activates by proximity. The steps below preserve the original plan.

**Goal** — Walk from a ridge across the Pelennor Fields to the first gate of Minas Tirith, turn around, and walk back without a visible break in the ground or a growing memory footprint.

**Architecture** — Add an opt-in exploration entry point beside the existing arena. One outdoor grid spans both regions. Region metadata describes scenery and routes, while proximity determines which terrain, scenery and collision are active.

**Tech stack** — Keep Vite, TypeScript, Three.js, Rapier and Vitest. Use static files served on demand. No backend changes are needed for this experiment.

**Design reference** — The supplied `GAME_DESIGN_KT.md` describes a large-feeling low-poly world that runs on low-end PCs, loads in sections and connects four landmarks. This plan proposes a first playable route and test values. Final scale, gameplay and hardware targets remain open.

## The journey

Start on a grassy ridge. Across the field, seven pale terraces rise against a dark mountain. A broken wall offers a shorter way down to the road. The road bends through a rocky cut, briefly hiding the city while the next stretch loads. On the far side, a bridge frames the gate. The player can cross the field off-road, reach the gate, activate a beacon and revisit it after the area unloads. The lit beacon tests whether the world remembers a visit.

| Route point | What the player sees | What we learn |
| --- | --- | --- |
| Ridge at x = −500 m | The city skyline about 1 km away | Can a player pick a direction without a marker? |
| Cut near x = 0 | The view narrows at the region boundary | Does the crossing work both on the road and around it? |
| Bridge at x = 300 m | Tower shapes give way to individual walls and stairs | Does the skyline stay aligned as detail arrives? |
| Gate at x = 500 m | A walkable forecourt and beacon | Can the player return to a changed place after eviction? |

These are test coordinates. Start with an 8 × 5 grid of 200 m tiles, x indices −4 through 3 and z indices −2 through 2. Keep the route near z = 100 m. The western half is the foothills and the eastern half is the fields and gate. Use hills and solid outer boundaries at the map edge. Only the route and its immediate surroundings need bespoke art.

## How the world grows

| Order | Destination | New problem to solve |
| --- | --- | --- |
| 1 | Pelennor Fields and Minas Tirith | Prove the approach first. Then open the seven city levels in stages using gates and switchbacks. |
| 2 | Weathertop | Build one winding ascent and a circular ruin. Test how much distant terrain needs to be visible from a summit. |
| 3 | Erebor and Dale | Cross from an exterior valley through mountain doors into a separately loaded hall. Test returning outside. |
| 4 | Mordor | Use the Black Gate and a pass to transition from plains to ash, with a volcanic skyline visible ahead. |

Treat these as separate playable destinations until travel times make sense. A possible western road runs from Weathertop through Rohan toward Gondor, with a northern branch toward Mirkwood and Erebor. Mordor lies east of Gondor. Test those links as short routes before committing to full regions. Measure minutes between interesting choices before choosing a total area. Leave sieges, bosses, quests and multiplayer world simulation for separate decisions.

## Global constraints

- Keep the default arena, fighter selection, touch controls and lobby working. Use local single-player exploration for the first experiment. No new character or combat systems.
- Use original low-poly blockouts. Start with prebuilt terrain, shared materials, instanced rocks and trees, and shadows off. A distant skyline carries no collision.
- Keep a 3 × 3 neighborhood fully active and preload the remaining 16 tiles of a 5 × 5 neighborhood when inside the map. Clip both at the edges. These are starting values to measure.
- Keep travel continuous when data is ready. When it is late, keep the last safe ground and show progress with a retry on failure. Reserve fades for long jumps or interiors.
- Before choosing procedural generation, review the GDC talk *Continuous World Generation in No Man’s Sky*. Record which ideas help this route and what needs browser measurements. Benchmark prebuilt content first.

## Review focus

| Failure case | Expected result | Task |
| --- | --- | --- |
| Crossing zero or cutting a corner diagonally | One consistent tile address and connected terrain | 1 |
| Turning back during a slow request | Stale results never overwrite newer data | 2 |
| Repeatedly unloading a large ground tile | Every physics subdivision disappears and neighboring tiles stay solid | 3 |
| Teleporting or respawning during a failed download | Player stays safe and can retry | 4 |
| Approaching from the side or revisiting after eviction | One aligned city silhouette and the correct beacon state | 5 |

## Implementation sequence

The checkboxes describe future work. For each task, write its tests first, run the listed command to confirm the intended failure, then implement and rerun it. Keep each passing task as a separate reviewable change.

### Task 1: Define the world and build a test route

**Files** — Create `src/world/exploration/grid.ts`, `route.ts`, `grid.test.ts` in the same folder, plus `scripts/bake-route.mjs` and generated `public/world/approach/*.json`.

- [ ] Test `tileAt(x: number, z: number): Tile` and `neighborhood(center: Tile, radius: number): Tile[]`. Expect `tileAt(-0.01, 200)` to equal `{x: -1, z: 1}`. At the origin expect 9 and 25 unique tiles for radii 1 and 2. At the northwest corner expect 4 and 9. Assert matching edge heights for every adjacent pair.
- [ ] Run `npm test -- run src/world/exploration/grid.test.ts`.
- [ ] Use floor division in world metres. Define `Tile = {x: number, z: number}` in `grid.ts`. Map each tile to a region, bounds and URL. Define `TileData` in `route.ts` with a tile address, world-space positions, triangle indices, vertex colors and prop transforms. Bake one terrain file per tile from a common edge grid. Keep these files out of the startup bundle.
- [ ] Run `node scripts/bake-route.mjs` twice. Check identical output, valid indices, 40 files and passing grid tests.

### Task 2: Load only nearby data

**Files** — Create `src/world/exploration/stream.ts` and `stream.test.ts`.

- [ ] With a fake loader, assert at most four requests in flight, one request per key, center first and no duplicate fetch when a preloaded tile becomes active. Resolve an abandoned request after a newer request for the same tile. Only the newer payload may survive.
- [ ] Run `npm test -- run src/world/exploration/stream.test.ts`.
- [ ] Implement `createStream(load: (tile: Tile, signal: AbortSignal) => Promise<TileData>)` with `focus(center: Tile): void`, `read(tile: Tile): TileData | 'pending' | 'failed'`, `retry(tile: Tile): void` and `dispose(): void`. Prioritize the inner ring, then the direction of travel. Cache decoded outer tiles without physics. Abort obsolete fetches and reject stale completions by request identity.
- [ ] Simulate 20 round trips with delayed responses and one failed fetch. After settling, assert at most 25 retained payloads, zero outstanding requests and no automatic retry loop. Rerun the stream tests.

### Task 3: Make terrain safe to add and remove

**Files** — Create `src/physics/TerrainColliders.ts`, `src/world/exploration/mountTile.ts` and `src/world/exploration/mountTile.sim.test.ts`. Extend `src/physics/PhysicsWorld.ts` for removable boxes.

- [ ] Test with real Rapier. Mount adjacent tiles, cross their seam in both directions with the existing motor and raycast both sides. Remove one tile twice. Its ground must disappear, the neighbor must remain, and the collider count must return to baseline after both unload.
- [ ] Run `npm test -- run src/world/exploration/mountTile.sim.test.ts`.
- [ ] Add `addRemovableBox(center: Vector3, size: Vector3, rotation: Quaternion, layer: number): () => void`. Reuse the existing 80 m subdivision logic. Test removal of all nine pieces of a 200 × 2 × 200 m box. Build sloping ground collision from the terrain triangles inside the physics module.
- [ ] Implement `mountTile(data: TileData, scene: Scene, physics: PhysicsWorld): { dispose(): void }`. Own each tile’s scene group, geometry, instances and collider handles. Keep shared materials alive until the world closes. Apply changes together before a movement tick and refresh queries once per changed batch. Avoid calling the arena’s whole-level builder for each tile.
- [ ] Rerun the simulation tests. Verify that disposing one tile leaves a shared material usable by the second.

### Task 4: Walk, reverse and jump between regions

**Files** — Modify `src/main.ts`. Create `src/core/ExplorationGame.ts`, `src/world/exploration/travel.ts` and `travel.sim.test.ts`.

- [ ] Simulate a missing diagonal neighbor, failed spawn, delayed jump and a respawn after the starting ground has unloaded. Verify no movement onto absent collision, successful retry and release of the old area after arrival.
- [ ] Run `npm test -- run src/world/exploration/travel.sim.test.ts`.
- [ ] Select `?world=approach` in `src/main.ts` after Rapier initialization. Keep the existing default boot path. Reuse the renderer, environment, fixed loop, input, movement and third-person camera with a simple explorer placeholder. Skip arena dummies, abilities and lobby initialization.
- [ ] Maintain a map of mounted tiles in `travel.ts`. Compare it with the desired inner ring each frame. Stage at most one new mount per frame to start. Release obsolete mounts once the replacement footing is queryable. Keep the old view intact during a long jump, then retire it after arrival. A failed jump can be cancelled by refocusing the stream on the player.
- [ ] Implement `requestTravel(target: Tile): void` and `canEnter(tile: Tile): boolean`. Prioritize spawn and destination collision. Check the swept path including capsule radius before moving. Move and reset the camera only after a successful destination ground query. Keep loading and retry controls responsive while movement waits.
- [ ] Rerun tests. Use `npm run dev` to compare the default arena and exploration route. Throttle delivery, reverse mid-crossing, go off-road and trigger a debug jump both ways. Confirm the arena still connects as before and exploration makes no lobby connection.

### Task 5: Make the destination readable and memorable

**Files** — Create `src/world/exploration/landmarks.ts`, `visits.ts` and `landmarks.test.ts`. Integrate with `src/core/ExplorationGame.ts`.

- [ ] Test that the distant model stays visible until the detailed model is ready, that hovering near a cutoff never shows duplicates, and that revisiting a disposed gate restores the lit beacon.
- [ ] Run `npm test -- run src/world/exploration/landmarks.test.ts`.
- [ ] Implement `updateCity(distanceM: number, gateReady: boolean): void` with one shared origin. Start with a skyline, add terraces inside 600 m and switch to the detailed gate inside 180 m once ready. Keep 30 m of extra distance before switching back. Store beacon activation in a session-owned `Set<string>` keyed by landmark ID.
- [ ] Rerun tests. Check the ridge, cut, bridge and gate in both directions. Tune exploration fog separately because the arena’s default fog can hide the distant city. Verify continuous ground behind the active area with a cheap distant terrain mesh. Check that the player can find the gate without a waypoint.

### Task 6: Decide whether to expand

**Files** — Create `src/debug/StreamingStats.ts`, `src/debug/StreamingStats.test.ts` and `docs/exploration-benchmark.md`. Wire counters into `src/core/ExplorationGame.ts`.

- [ ] Test `summarizeFrames(samplesMs: number[]): { p95: number, max: number }` on 95 frames of 16 ms and five of 100 ms. Expect p95 of 16 ms and max of 100 ms using nearest rank.
- [ ] Run `npm test -- run src/debug/StreamingStats.test.ts`, implement the summary and rerun. Record frame times, dropped ticks, download bytes, fetch and activation time, draw calls, triangles, geometry and texture counts, live tiles and colliders.
- [ ] Run `npm run check` and `npm run build`. Serve the build with `npx vite preview`. Record hardware, browser, resolution, settings and network profile. Compare cold start, warm return, sprint, diagonal shortcuts, throttled delivery, failed requests and 20 round trips.
- [ ] Use a provisional target of p95 frame time ≤ 33.3 ms at 1280 × 720 on an agreed low-end PC during ordinary traversal. Investigate any crossing stall over 100 ms. Report the slow-network waits separately. Require zero falls through missing ground, no full-world startup fetch, and stable resource counts at identical settled viewpoints.
- [ ] If results miss the target, identify the bottleneck before changing one variable at a time. Compare smaller tiles for activation spikes, larger tiles for request overhead, or earlier preloading for late arrivals. Rerun the same route. Record untested hardware explicitly.

## Decisions before expanding

Choose the minimum PC and frame-rate target, the fastest supported travel method, and whether exploration will share multiplayer sessions. These determine preload distance, simulation radius and when networking work begins. Keep world size and optional connecting regions open until the route is enjoyable and the measurements support expansion.
