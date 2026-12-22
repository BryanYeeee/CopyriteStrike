# Colosseum

Start Game or `/?world=colosseum` opens the arena. The former `?world=approach` bookmark opens the same map. The v2 exploration worlds are legacy. The original sandbox and its shared practice lobby remain accessible at `/?world=training`.

The oval has 129,600 square metres of playable ground before the tunnels. The player enters under red standards and the three solo opponents enter under blue standards opposite. The Solo enemies setting controls their presence. Hold the right mouse button as Spidass to attach to a column. F4 returns the fighter to the entry tunnel.

## Rendering

Static architecture shares instanced geometry. At startup, the renderer captures the map and sky in a half-float cubemap and prefilters it for indirect lighting and rough reflections. A single directional depth bake covers the static set. Moving fighters receive approximate contact shadows on the ground. The sun direction for this bake is fixed. Night mode grades the map without rebaking the daylight probe. Surfaces use packed normal, roughness and occlusion maps, with ACES tone mapping and browser multisampling. The HUD and combat effects stay outside the capture.

Run `npm test -- run src/world/colosseum` for gate, traversal, swinging and pursuit tests. Use F2 to inspect real-time performance.
