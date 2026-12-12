# Turbo Vice

A 3D pixel-art coastal island driving sandbox and procedural building studio built with Three.js, featuring low-resolution orthographic rendering, `NearestFilter` pixel textures, and depth/normal ink outlines.

## Running Locally

Start the Bun live-reload dev server:

```bash
bun dev-server.ts
```

To enable multiplayer, also start the authoritative Bun WebSocket server in a second terminal:

```bash
bun run server
```

Run server & shared simulation tests:

```bash
bun test
```

Then open:
- **Lobby & Island Select:** `http://localhost:5173/lobby.html`
- **Game World:** `http://localhost:5173/game.html`
- **Procedural 3D Building Studio:** `http://localhost:5173/buildings3d/index.html`

## Project Structure

```
game.html                 Main 3D coastal island game entry point
index.html                Reserved for landing / login screen
dev-server.ts             Bun static + live-reload dev server (port 5173)

game3d/                   3D Island World & Driving Engine
  island.js               2x-wide coastal island terrain, beach, bridges, piers & roads
  world.js                Populates island blocks with procedural 3D buildings & trees
  foliage.js              Stylized 3D tropical palms and leafy trees
  car.js                  Drivable retro 3D coupe with arcade physics & collisions
  renderer.js             Low-res pixel-art WebGL renderer with depth/normal outlines
  main.js                 Game loop, input handling, camera modes, and 2D minimap

buildings3d/              Standalone Procedural 3D Building System
  index.html / viewer.js  Interactive building studio UI
  generator.js            Seeded recipe generator & preset registry (Refs #1–#7)
  renderer.js             Studio pixel-art WebGL renderer
  textures.js             Procedural NearestFilter siding, shingle, corrugated & sign textures
  geometry.js             World-space UV boxes, gable/hip/lean-to roofs, stairs & railings
  props.js                Windows, AC units, doors, awnings, chimneys, signs & yard clutter
  archetypes/             Isolated building archetype builders (bungalow, cottage, stilt, stand)
```

## Controls (`game.html`)

- **WASD / Arrow Keys:** Drive & steer
- **Space:** Brake
- **M:** Toggle between **Drive Cam** and **Island Map** overview
- **Mouse Drag / Scroll:** Orbit & zoom camera

## Accounts (dev)

1. `bun run server` (API/WS on :3001, memory DB unless `DATABASE_URL` is set) and `bun run dev` (static on :5173).
2. Open http://localhost:5173/landing.html, sign up, press Play. `game.html` redirects to landing without a valid session.
3. Set `ADMIN_EMAILS=you@mail.com` in `.env`; that account gets role admin and can use http://localhost:5173/admin.html.
4. `bun test server/test`, `bun run loadtest`.

### Playtest Dockside Drop

Join **Vice Key** from the lobby. Open **Player Menu** with **Esc** or the mobile **MENU** button, select **Missions**, and start **Dockside Drop**. Enter a vehicle with **F** or **E**. Drive through the gold pickup ring on the marina road, then reach the cyan drop-off ring within 45 seconds. Follow the matching diamonds on the minimap. The first clear pays **$750**, shown in **Profile**. You can replay the route or abandon it from **Missions**. Leaving the room ends the current run.

Contracts live in `data/missions/contracts.json` and reference region-specific zones in `data/mission-anchors.json`. Add entries using the existing menu trigger, sequential `reach_zone` objectives, optional per-step timers, and cash rewards. The server publishes a contract in regions with every required anchor. Run `bun test server/test/missions.test.js` to check the catalog and online flow.


### Local PostgreSQL (no install)

`bun run db` starts an embedded PostgreSQL on port 54329 (data in `.pgdata/`). `.env` -> `DATABASE_URL=postgres://vicekey:vicekey@localhost:54329/vicekey`. Start it first, then `bun run server`. `bun run test:pg` runs the account tests against it (WIPES that DB's public schema).
