# Turbo Vice

A 3D pixel-art coastal island driving sandbox and procedural building studio built with Three.js, featuring low-resolution orthographic rendering, `NearestFilter` pixel textures, and depth/normal ink outlines.

## Running Locally

Run `bun install` once, then start the game from the checkout you want to test.

```bash
bun run dev
```

Open the URL printed in the terminal — it shows both the local URL and the LAN URL for your phone. The launcher serves the website, API, and multiplayer connection on one port, binds `0.0.0.0` so other devices on your Wi-Fi can connect, and automatically replaces a stale instance of the same checkout, so repeated `bun run dev` always restarts with the current code. It prefers `http://localhost:5173` and picks another port if a different checkout already uses it. Use `bun run dev 5180` to pin a port. On Windows, double-click `dev-servers.bat` for the same launcher.

By default, when `.env` points `DATABASE_URL` at the embedded local PostgreSQL database, dev runs in **persistent mode**: accounts survive restarts in the main checkout’s `.pgdata`. Use `bun run dev:memory` for disposable in-memory accounts, and `bun run dev:db` to explicitly force the database (required when `DATABASE_URL` is blank or non-local).

Game and map editor tabs stay open when files change. Use **Dev update ready · Reload** to apply client or map edits after saving your work. Backend and shared simulation edits can still restart Bun, but the game keeps its rendered city and tries to rejoin the same island for up to a minute. Local reloads within that window also resume the same island without the lobby; sign-in and island access still apply.

The terminal shows the running branch and checkout. Browser assets live-reload, and Bun restarts the game server when backend modules change. Press **Ctrl+C** to stop the game. After a branch switch, run the command from the checkout you intend to play.

The launcher uses `DATABASE_URL` from `.env`. Linked worktrees use the main checkout’s `.env` if they have no local one. The built-in PostgreSQL database starts on demand and keeps accounts in the main checkout’s `.pgdata` across restarts. A blank `DATABASE_URL` selects disposable in-memory accounts. Changing ports can require signing in again with the same account.

## Shop interiors and NPCs

Open `/buildings3d/index.html` on your local server, select **Interiors**, and choose **Play in Game · Offline** to test a room with the full game loaded. Start with the [interiors developer guide](docs/interiors.md) for NPC routines, keyboard dialogue, purchases, server validation, and how to add a venue.

## Project Structure

```
game.html                 Main 3D coastal island game entry point
index.html                Reserved for landing / login screen
dev-local.js              One-command local game launcher
dev-server.ts             Standalone static live-reload server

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

1. Run `bun run dev`, open the printed URL, and sign in or create an account.
2. Open `/admin.html` on the same machine as the server for local admin access. The page and its API are restricted to direct localhost connections; remote clients are denied. For a remote server, forward the app's listening port directly over SSH (bypassing the public proxy) and open the forwarded localhost URL.
3. Run `bun test server/test` for server tests or `bun run loadtest` for the load test.

### Playtest Dockside Drop

Join **Vice Key** from the lobby. Open **Player Menu** with **Esc** or the mobile **MENU** button, select **Missions**, and start **Dockside Drop**. Enter a vehicle with **F** or **E**. Drive through the gold pickup ring on the marina road, then reach the cyan drop-off ring within 45 seconds. Follow the matching diamonds on the minimap. The first clear pays **$750**, shown in **Profile**. You can replay the route or abandon it from **Missions**. Leaving the room ends the current run.

Contracts live in `data/missions/contracts.json` and reference region-specific zones in `data/mission-anchors.json`. Add entries using the existing menu trigger, sequential `reach_zone` objectives, optional per-step timers, and cash rewards. The server publishes a contract in regions with every required anchor. Run `bun test server/test/missions.test.js` to check the catalog and online flow.


### Local PostgreSQL (no install)

`bun run db` is available for starting the embedded database separately on port 54329. `bun run test:pg` wipes the configured test database’s public schema. Give it a separate test database to preserve local accounts.
