# Multiplayer lobby

The production frontend at [Copyrite Strike](https://copyritestrike.bryanyee186.workers.dev/) connects to a dedicated Cloudflare Worker. One SQLite-backed Durable Object owns all WebSocket connections and admits seven players, including the local player. A player can retry after the lobby fills. Leaving frees a slot.

The Worker relays movement, fighter swaps, form changes, and visual effects. Remote fighters have collision capsules sized to their current form and stance. Fighter swaps keep the current lobby connection, position, and camera.

Players in a lobby share one set of training dummies. One client simulates their movement and knockback, and the Worker sends the latest state to other players and new arrivals. The Worker prefers a client with the game visible and hands off the latest dummy state when the host leaves or another player takes over.

## Distance filtering

The Colosseum horde runs locally. The Worker filters movement only in the shared training lobby. It sends all changes to peers within 120 m, every second routine movement update to peers between 120 and 220 m, and every fourth update beyond 220 m. At the maximum send rate that gives 8, 4 and 2 updates per second respectively. Distance is measured between the latest fighter positions in 3D. Looking away never suppresses an update.

A remote client blends each reduced-rate snapshot over the corresponding interval. First snapshots, changes of fighter, form, stance, pose and grounded state, stops, large jumps in position, and live effects bypass the filter. Dummy state, host handoffs and commands use their original delivery paths. This reduces outgoing relay traffic. Client uploads to the Worker keep their original cadence.

A local four-socket check with one moving sender and three receivers at 20, 160 and 280 m delivered 8, 4 and 2 of eight steady movement packets. All three saw the jump event and stop. The far client received every update again on moving within 30 m.

## Local development

Run these in separate terminals. Open more than one tab at `http://localhost:5173` to share the local lobby.

```sh
npm run dev:multiplayer
VITE_LOBBY_URL=ws://localhost:8787/api/lobby npm run dev -- --strictPort
```

Run `npm run dev` for standalone practice. The Worker permits the configured frontend origin, so update `FRONTEND_ORIGIN` in the Worker configuration when changing frontend hosts. Use `VITE_LOBBY_URL` at frontend build time to point to a different lobby deployment.

## Deployment

Deploy the lobby with `npm run deploy:lobby` using a Workers Free account. Deploy the matching Vite build to the existing frontend Worker through its existing deployment process. The lobby configuration is in the `worker` directory.

The lobby uses hibernating WebSockets, has no background tick, and stores connection state in WebSocket attachments. Clients batch changed snapshots, effects, and dummy commands up to eight times per second, with an extra update when page visibility changes. Cloudflare meters incoming WebSocket messages at a 20:1 ratio toward the 100,000 Durable Object requests per day on Free. At seven players continuously sending eight updates per second, that allocation covers about ten hours in a day before accounting for other requests. Idle clients skip unchanged snapshots. The host still sends shared dummy updates while the moving dummy is active. [Cloudflare Durable Objects pricing](https://developers.cloudflare.com/durable-objects/platform/pricing/)
