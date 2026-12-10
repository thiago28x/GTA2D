# Parallel External-Agent Tasks (Codex / Outside Agents)

These briefs are designed so external agents can work **in parallel** on separate Git branches without colliding with `main` or each other.

## Rules for Every External Agent
1. **Create your own branch first** using the exact command at the top of your assigned task file (e.g. `git checkout main && git checkout -b feat/day-night-cycle`). Never commit directly to `main`.
2. **Only create/edit the files listed in your brief.** Do not refactor `server/index.js`, `server/world/room.js`, `shared/protocol.js`, or `game3d/main.js` unless explicitly listed — expose clean modules/APIs that `main.js` or `room.js` can wire in during merge.
3. **Follow the repo stack:** plain ES module JavaScript (`type: "module"`), Bun runtime (`bun test`), Three.js `0.170.0` (for `game3d/`/`cars3d/`), and English Conventional Commits.
4. **Run the verification command** in your brief before finishing.

## Task Index

| File | Branch | Scope |
| --- | --- | --- |
| `01-day-night-cycle.md` | `feat/day-night-cycle` | 20-min sky/sun/shadow/street-lamp cycle synced to `worldTime` |
| `02-vehicle-damage-explosions.md` | `feat/vehicle-damage` | Vehicle HP, smoke, fire, detonation & chain-reaction explosions |
| `03-vehicle-catalog-and-suspension.md` | `feat/vehicle-roster-suspension` | Vehicle specs (traffic, Bugatti/hypercar, police, seaplane) + suspension pitch/roll |
| `04-modular-npcs.md` | `feat/modular-npcs` | Modular pixel-art townspeople + sidewalk/crosswalk/dodge AI |
| `05-road-traffic-ai.md` | `feat/road-traffic-ai` | Lane-following AI traffic with curved intersection turns |
| `06-crime-wanted-system.md` | `feat/crime-wanted-system` | Vehicle ownership, witnesses, crime points, 1–6 wanted stars & police states |
| `07-weapons-and-hud.md` | `feat/weapons-and-hud` | Firearms catalog, weapon wheel UI, muzzle flash, hit markers & screen shake |
| `08-missions-engine.md` | `feat/missions-engine` | Dialogue & objective runner (Brian, ice-cream truck chase, seaplane air-drop) |
| `09-vps-ops-and-loadtest.md` | `chore/loadtest-and-vps` | 25→50 bot WebSocket load test + systemd & PostgreSQL backup/LTS scripts |
