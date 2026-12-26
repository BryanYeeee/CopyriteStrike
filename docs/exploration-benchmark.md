# Legacy exploration maps

The valley, Minas Tirith and the summit are archived as of v2. The old approach link launches the Colosseum. The benchmarks and instructions below describe the previous build.

## The road to the ruined arena

Choose **Explore Gondor** from the title screen or open `/?world=approach`. Choose a fighter and press Play. Follow the 3.5 m wide road east through the valley at night. The path rises 18 m over its final 72 m and opens onto an empty stone arena. Drifting clouds gather around the rim and the sides of the ridge. The ruined walls are 84 m apart. Press **T** from the ridge to start 60 m before the uphill stretch.

| Control | Action |
| --- | --- |
| WASD and mouse | Move and look |
| Shift, Space, C | Use your fighter’s movement controls |
| Mouse buttons, Q, E, number keys | Use the equipped fighter’s abilities |
| Tab | Switch fighters in place |
| Esc | Release the pointer and show the menu |
| N | Toggle night |
| F2 | Toggle the existing debug HUD, including streaming counters |
| T | Test travel to the opposite end of the route |
| F4 | Return to the ridge |
| R, X | Retry failed terrain or cancel a pending jump |

## Narrow valley desktop check

The cliff bases are 8.6 to 11.4 m apart along the main route and widen over the final approach to the ridge. The road, collision strips and fog share the same height function. The mist samples 14 depths at half the screen width and height. The composite uses scene depth to keep fog behind the fighter from bleeding over the silhouette. It also shades the upper fog without a second ray march.

Before the arena was added, in a local headless Chrome run at 1920 × 1080 and pixel ratio 1, the Vite development build averaged 60 FPS at the ridge, during a sprint and at the gate. The respective 95th-percentile frame intervals were 16.8, 16.7 and 16.7 ms. Each sample covered 120 animation frames after a 1.3-second warmup. These short samples exclude initial shader compilation and do not measure an entire traversal.

## Historical desktop observations before the valley and fighter integration

The measurements below used the original standalone traveler. The shared fighter system adds character models, abilities and the standard HUD, so profile the selected fighter separately when comparing performance.

Tested locally on an Apple M2 with 16 GB RAM using headless Chrome 159.0.8154.110, a 1280 × 720 viewport, pixel ratio 1, antialiasing on and real-time shadows off. The production build ran on Vite preview over loopback. The desktop target of 33.3 ms at the 95th percentile remains provisional until tested on a low-end PC.

| Browser exercise | Frame intervals sampled | p95 | Longest |
| --- | ---: | ---: | ---: |
| Sprint from the ridge to the beacon along the road | 4,784 | 17.5 ms | 65.0 ms |
| Short sprint and diagonal movement off-road | 223 | 19.0 ms | 38.9 ms |
| Jump to the gate approach, walk to the beacon and return | 375 | 18.2 ms | 84.2 ms |
| 20 additional round trips using T | 630 | 25.5 ms | 61.9 ms |

These are individual runs using elapsed time between animation callbacks, including screenshots during the long run. The long run used automatic steering along the baked road. It crossed the cut and bridge, reached the beacon and lit it without a teleport. The return-trip simulation separately drives the movement motor both ways against the baked ground. The long run preceded the perimeter and retry fixes. The other rows include those fixes. All samples preceded the final adjustment keeping the gate visible from the bridge. Unit tests were running concurrently during some measurements.

- The cold ridge sample reached nine active tiles with zero remaining requests in 2.36 seconds from navigation. It read 429 KiB of decoded terrain JSON across 20 of 40 files. The world edge clips the 5 × 5 neighborhood. Along the road the peak was 25 retained tiles and the active count remained at nine after each load settled.
- After each of 20 return trips the gate view had 68 geometries and 469 colliders. The ridge had 71 geometries and 714 colliders. Counts come from Three.js and Rapier and do not measure heap or total GPU memory.
- With a simulated 120 ms delay per request and a deliberately failed spawn download, retry restored play. Cancelling a delayed jump retained the old ground. The exploration page opened no lobby socket. Starting the arena afterward reached the training HUD. Live multiplayer was not tested.
- The largest build chunk is the existing Rapier compatibility bundle, 4.33 MB minified and 1.67 MB gzipped. Vite reports a size warning. Terrain files stay separate from the JavaScript.

## Reproduce

1. Run `node scripts/bake-route.mjs` with Node 22.18 or newer after editing terrain. Run `npm run check` and `npm run build`, then `npx vite preview`.
2. Open `/?world=approach&debug=1` in a fresh browser context at 1280 × 720 and choose a fighter. Record initial JSON requests and note the first frame with two active tiles and zero requests. The HUD measures the most recent fetch, peak mount time in each 300-frame window, and cumulative decoded bytes including cached responses.
3. Follow the winding road between the cliffs and climb the path to the arena. Try a diagonal shortcut, reverse direction near a seam and return to the ridge. Check the camera and footing throughout.
4. Use T to travel back and forth 20 times. Wait for two active tiles and zero requests at each end. Compare settled resource counts at matching viewpoints. Use browser frame traces for an entire run since the HUD resets its frame window.
5. Block `/world/approach/-2_0.json` on reload, unblock it and press R. Add network latency, then press T and X during loading. Confirm a safe return. Repeat on the target PC before expanding the map.

## Design decision

The [GDC session overview on continuous world generation](https://www.gdcvault.com/play/1024265/Continuous-World-Generation-in-Noby) describes a pipeline from terrain creation to population and simulation. This experiment separates terrain preparation from runtime activation. The build script produces five collision strips. The renderer builds a continuous floor and two cliff faces from the same cross sections. The walls have vertical collision planes. There are no surrounding terrain tiles. Ground fog uses the scene depth and terrain height, with half-resolution sampling on each axis and a depth-aware composite.
