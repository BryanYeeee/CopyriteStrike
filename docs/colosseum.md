# Colosseum

Start Game or `/?world=colosseum` opens the arena. The former `?world=approach` bookmark opens the same map. The v2 exploration worlds are legacy. The original sandbox and its shared practice lobby remain accessible at `/?world=training`.

The oval has 129,600 square metres of playable ground before the tunnels. The player enters under red standards. There are no enemies at first. Press **8**, **9** or **0** to spawn a small, medium or big one ahead of you, or **F8** to toggle the selected enemy group ([arena-horde.md](arena-horde.md)). Hold the right mouse button as Spidass to attach to a column. F4 returns the fighter to the entry tunnel.

Three practice dummies stand just beyond the player entrance. The standard target is slightly left of centre, the moving target circles farther left, and the heavy target is on the right. Press **P** to reset their positions and damage.

## Rendering

Press **N** during play to switch between [daylight](screenshots/colosseum-day.png) and [moonlight](screenshots/colosseum-night.png). The game saves the setting in your browser. At night the galleries glow and the entrances stay lit for navigation.

Static architecture shares instanced geometry. At startup, the renderer captures the map and daylight sky in a half-float cubemap and prefilters it for indirect lighting and rough reflections. A single directional depth bake covers the static set. Moving fighters receive approximate contact shadows on the ground. The moon follows the same direction as the sun so the night shaders can reuse the shadow map and adjust the probe lighting without a new capture. Surfaces use packed normal, roughness and occlusion maps, with ACES tone mapping and browser multisampling. The HUD and combat effects stay outside the capture.

Run `npm test -- run src/world/colosseum` for gate, traversal, swinging and pursuit tests. Use F2 to inspect real-time performance.
