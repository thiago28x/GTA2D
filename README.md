# Turbo Vice

A 3D pixel-art coastal island driving sandbox and procedural building studio built with Three.js, featuring low-resolution orthographic rendering, `NearestFilter` pixel textures, and depth/normal ink outlines.

## Running Locally

Run `bun install` once, then start the game from the checkout you want to test.

```bash
bun run dev
```

Open the URL printed in the terminal. The launcher serves the website, API, and multiplayer connection on one port. It prefers `http://localhost:5173` and picks another port if a different checkout already uses it. Use `bun run dev 5180` to pin a port. On Windows, double-click `dev-servers.bat` for the same launcher.

The terminal shows the running branch and checkout. Browser assets live-reload, and Bun restarts the game server when backend modules change. Press **Ctrl+C** to stop the game. After a branch switch, run the command from the checkout you intend to play.

The launcher uses `DATABASE_URL` from `.env`. Linked worktrees use the main checkout’s `.env` if they have no local one. The built-in PostgreSQL database starts on demand and keeps accounts in the main checkout’s `.pgdata` across restarts. A blank `DATABASE_URL` selects disposable in-memory accounts. Changing ports can require signing in again with the same account.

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
2. Set `ADMIN_EMAILS=you@mail.com` in `.env` and restart the launcher to grant that account access to `/admin.html`.
3. Run `bun test server/test` for server tests or `bun run loadtest` for the load test.


### Local PostgreSQL (no install)

`bun run db` is available for starting the embedded database separately on port 54329. `bun run test:pg` wipes the configured test database’s public schema. Give it a separate test database to preserve local accounts.
