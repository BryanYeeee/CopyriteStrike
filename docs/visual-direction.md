# Visual direction and performance

## 1. Direction
Atmosphere over detail: lighting, silhouettes, color temperature and depth carry the image. Golden-hour sunset, a low warm sun raking down an avenue, cool blue-violet shade, long shadows, haze that dissolves the distance into the sky. Geometry is simple boxes, textures are generated in code, there's no post-processing, and the character pops through contrasting color and a rim light.

## 2. Palette (single source: `render/atmosphere.ts`, shared by sky, fog and lights)
| Role | Color |
|---|---|
| Sun light | #FFB16A |
| Sky zenith | #27325E |
| Horizon, sun side | #FF9A5C |
| Horizon, away from sun | #8A8FB8 |
| Hemisphere sky / ground | #7A90C0 / #3B2F2A |
| Facades (desaturated) | #8B9099, #A0968C, #6F7C88, #9A8F86, #7E8794 |
| Lit windows (emissive) | #FFC98A |
| Asphalt / sidewalk | #2E3036 / #77736D |
| Road markings white / amber | #DCD6C8 / #D9A13F |
| Spidass suit / accent / scarf | #1B1E24 / #2BF0D0 / #F2EEE6 |

The teal and white character set against a warm orange world is a complementary contrast and the main way the player separates from the environment.

## 3. Renderer (`render/Renderer.ts`)
- `new WebGLRenderer({ antialias: graphics.antialias, powerPreference: 'high-performance', stencil: false })`.
- `outputColorSpace = SRGBColorSpace`, `toneMapping = ACESFilmicToneMapping`, `toneMappingExposure = graphics.exposure`.
- Pixel ratio = `min(devicePixelRatio, graphics.maxPixelRatio) × renderScale` (renderScale comes from the governor).
- Shadows enabled, using the PCF soft variant the installed three version recommends.
- Camera near 0.1, far 1500.

## 4. Lighting (`render/Lighting.ts`)
- **Sun:** one `DirectionalLight`, the only shadow caster. Direction toward the sun = (sin az·cos el, sin el, cos az·cos el), defaulting to az 262°, el 11°. The main avenue runs along X, so the sun sets *down the avenue*: warm light runs along the street while the flanking facades sit in cool shade, and shadows stretch along the road.
- **Shadow follow:** an orthographic shadow camera ±`shadowExtent` around the player, near 1, far 700. Light position = target + dirToSun × 350. Snap the target to the shadow-map texel grid in light space so shadows don't shimmer while moving. Start at bias −0.0004 and normalBias 0.04, then tune.
- **Fill:** a `HemisphereLight` (cool sky over warm dark ground). This is what makes shadowed faces read blue-violet against warm lit faces.
- **Environment (medium/high):** PMREM of the sky dome → `scene.environment`, at `envIntensity`. Regenerate on sun-param changes (debounced 300 ms). It gives cheap, convincing ambient and specular.
- No other light sources. Lamp bulbs and windows are emissive only.

## 5. Sky (`render/Sky.ts`)
A dome (radius 1200, `BackSide`, `depthWrite: false`, `fog: false`, renderOrder −1) that follows the camera, with a small custom shader:
- Horizon color = mix(cool, warm) by `pow(dot(dirH, sunDirH)·0.5 + 0.5, 3)`. Gradient to zenith by `pow(max(dir.y, 0), 0.45)`.
- Sun glow `pow(max(dot(dir, sunDir), 0), 12)·0.6` plus a sun disc. Below the horizon, fade to the fog color.
- Dither (`± 0.5/255` hash noise) to prevent gradient banding.

## 6. Fog
- `FogExp2`, density `fogDensity` (0.0035: about 40% at 200 m and 86% at 400 m), with the color matched to the horizon.
- **Directional fog** (T15): override `ShaderChunk.fog_fragment` (plus a world-position varying) at startup so the fog color blends from cool to warm as the view direction approaches the sun. One dot product per fragment. This sells the sunset more than any other single trick.

## 7. Materials and cheap detail (`render/materials.ts`)
- `MeshStandardMaterial` for the world and the character. `MeshLambertMaterial` for the backdrop.
- **Windows:** one 256×512 canvas texture generated at startup: a window grid with about 12% lit warm through an `emissiveMap`. It's shared by every building, tinted by material color, with UVs scaled in meters so windows keep a constant real size. Anisotropy 4.
- **Fake AO:** building vertex colors darken over the bottom 8 m (0.55 → 1.0; boxes with a few height segments), plus soft dark gradient decals around building footprints on the ground.
- **Markings:** thin quads 0.01 m above the asphalt, merged into one mesh with `polygonOffset`.
- Merge static geometry per material (buildings, ground, sidewalks, markings, lab, decals). Lamp posts and the backdrop use `InstancedMesh`. Static meshes get `matrixAutoUpdate = false`.

## 8. Urban sandbox (`world/levels/urbanSandbox.ts`)
Data only. `buildLevel.ts` turns each solid into a mesh and a collider (cuboids; ramps as rotated cuboids).

- **Ground:** 360 × 360 m centered on the origin. Invisible boundary walls at ±180 m, 300 m tall.
- **Avenue** along X, z ∈ [−12, 12]. Sidewalks z ∈ [−17, −12] and [12, 17], raised 0.15 m (this tests autostep). **Cross street** along Z, x ∈ [20, 40]. Markings: dashed lanes, an amber double center line, crosswalks, and a distance strip in the lab.
- **Towers** (x range, z range, tiers as height ranges with inset):
  | Id | x | z | Tiers |
  |---|---|---|---|
  | N1 | −95…−61 | −55…−25 | 0–55; 55–85 inset 4; spire 85–100 (2×2) |
  | N2 | −45…−5 | −53…−25 | 0–60; rooftop tank 8×8×6 |
  | N3 | 60…90 | −51…−25 | 0–70; 70–95 inset 3; 95–110 inset 6 (landmark) |
  | S1 | −60…−24 | 25…57 | 0–70 |
  | S2 | 58…86 | 25…53 | 0–48 (low; its roof is reachable) |
- **Anchors** (generated per tier box, offset 0.3 m outward so LOS rays don't hit their own building): 4 roof corners + 4 roof-edge midpoints; anchors on the 4 vertical corner edges every 12 m from 18 m up to the tier top; spire tips; rooftop prop corners. About 170 in total. The rows along the corners matter: the street must be within `anchorMaxDistance` of something.
- **Movement lab** (x 110…170, z −25…25): ramps of 15° and 30° (12 × 6 m); a 60° unwalkable wedge; a slide tunnel 12 m long and 4 m wide with 1.2 m clearance; step boxes 0.3 / 0.6 / 1.2 / 2.5 / 4.0 m; a 20 × 6 m wall for scraping; a distance strip painted every 1 m with bold lines every 5 m.
- **Props:** lamp posts every 25 m along both avenue sidewalks (instanced; collider in `CAMERA_IGNORE`), a few concrete barriers.
- **Backdrop:** about 50 instanced boxes in a ring 350–700 m out, 40–220 m tall, dark blue-grey, fogged into silhouettes. No collision, no shadows. Placed by a seeded PRNG in the level data.
- **Spawn:** (100, 0, 0), yaw 90° (facing west, into the sunset).

## 9. Player readability
- **Rim light:** the character material's `onBeforeCompile` adds `rimColor·pow(1 − saturate(dot(N, V)), 3)·0.6` (rim #9FE8FF) to emissive. Nearly free, strong separation.
- **Blob shadow / landing marker:** a transparent radial decal on the ground directly below the player (raycast down 60 m each frame). Opacity lerps 0.55 → 0.12 and scale 1.0 → 0.55 over 0–15 m of height. Always on: with a low sun the real shadow falls far to the side, so this is the landing cue.
- **Vignette:** a CSS radial-gradient overlay (`pointer-events: none`). Free.

## 10. Spidass and presentation
**Identity (original):** a lean urban acrobat, 2.05 m tall with long limbs (built at 1.8 m, scaled by standingHeight / 1.8). Charcoal bodysuit with electric-teal accent lines along the limbs and spine (slightly emissive). A fitted hood with one wide teal visor band (a single slit, no eye lenses). A long off-white scarf with teal tips. Chunky gunmetal forearm line-launchers with teal emitters, where the tether comes from. Silhouette keys: hood, scarf, forearm launchers.
**Never:** spider emblems, web-line patterns, a red/blue scheme, large white eye lenses, or any existing hero's mask shape or logo.

**Rig (`presentation/ProceduralRig.ts`):** a primitive mesh per bone on joints root (feet) → hips → spine → chest → neck → head; shoulder → upperArm → foreArm → hand (L/R); hip → thigh → shin → foot (L/R). Sockets `handL`, `handR`, `chest`. Each joint blends toward the target pose by quaternion slerp (sharpness ≈ 18/s). Flip and roll rotations go on the root, on top of the pose. Banking: roll the body into turns from lateral acceleration (≤ 20°). Model height smoothly follows the capsule profile over `slideTransitionTime`.

| Pose | Read |
|---|---|
| idle | relaxed, slight breathing bob |
| run | cycle driven by distance (phase += speed·dt / stride), arms counter-swing |
| sprint | ninja run: torso pitched ~35° forward, arms swept back ~70° and held, fast legs |
| crouch | low, knees bent, small shuffle cycle |
| jump | knees tucked, arms rising |
| doubleJump | a 360° flip about `up × airJumped.dir` over `flipDuration` (front, back, side or diagonal), tucked mid-flip |
| fall | limbs spread, slight flail |
| land (overlay) | squash (root scale y → 0.85, knees bend), recovering in ~0.12 s, scaled by impact speed |
| slide | leaning back, lead leg extended, rear leg tucked, one hand trailing near the ground |
| roll | tuck + 360° forward tumble driven by `stateProgress` |
| swing | procedural; see `spidass-kit.md` §11 |

New moves and ability animations: `spidass-kit.md` §11. One-shots (shots, throws, spins) play on `presentation/ActionLayer.ts` over the locomotion pose. The rig and look are built in phase 2's T18.

## 11. Performance budget and quality
**Target:** 60 FPS at 1080p on *medium* with an integrated GPU (Iris Xe / Radeon 680M class), and *high* on discrete GPUs.
**Budget:** ≤ 120 draw calls · ≤ 250k triangles · 1 shadow-casting light · 0 post-processing passes · JS ≤ 4 ms per frame · no steady-state per-frame allocations · procedural textures only (≤ 16 MB GPU).
**Shadows:** casters are buildings, lab solids, the character and lamp posts. Receivers are the ground, sidewalks, buildings and lab. The ground plane doesn't cast, and the backdrop is excluded.

| Setting | Low | Medium | High |
|---|---|---|---|
| maxPixelRatio | 0.75 | 1.0 | 1.5 |
| antialias (reload) | off | on | on |
| shadows | off (blob only) | 1024, ±45 m | 2048, ±70 m |
| environment map | off | on | on |
| directional fog | off | on | on |

`auto` means medium plus the **PerformanceGovernor**. Selecting a tier writes its bundle into the graphics params as overrides, which you can then tweak one by one. The governor (when `adaptiveResolution` is on) watches a rolling frame-time average: above 18.5 ms for 2 s it lowers renderScale by 0.1 (minimum 0.6); below 13 ms for 5 s it raises it by 0.05 (maximum 1.0). It never touches the sim.

## 12. `graphics` section (common)
| Key | Unit | Default | Range | Applies |
|---|---|---|---|---|
| quality | choice | auto | auto/low/medium/high | writes bundle |
| maxPixelRatio | × | 1.5 | 0.5–2 | live |
| antialias | bool | true | | reload |
| shadows | bool | true | | live |
| shadowMapSize | choice | 2048 | 512/1024/2048/4096 | rebuild |
| shadowExtent | m | 70 | 20–150 | live |
| exposure | — | 1.0 | 0.3–2.5 | live |
| sunElevation | deg | 11 | 2–60 | live (env rebuild debounced) |
| sunAzimuth | deg | 262 | 0–360 | live (env rebuild debounced) |
| sunIntensity | — | 3.0 | 0–8 | live |
| skyLightIntensity | — | 0.9 | 0–3 | live |
| envIntensity | — | 0.35 | 0–1.5 | live |
| fogDensity | 1/m | 0.0035 | 0–0.02 | live |
| directionalFog | bool | true | | live |
| adaptiveResolution | bool | true | | live |
