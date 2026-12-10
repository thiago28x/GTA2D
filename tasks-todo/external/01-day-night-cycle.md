# Task 01: Continuous Day-and-Night Cycle & Street Lamps

## Git Branch (Run First)
```bash
git checkout main && git checkout -b feat/day-night-cycle
```
- **Do NOT commit to `main`.**
- **Allowed files:** `game3d/day-night.js` (create). Do not edit `game3d/main.js` or `game3d/renderer.js`.

## Goal
Implement a continuous ~20-minute day-and-night lighting controller driven by normalized `worldTime` in `[0, 1)` (matching `NET_DEFAULTS.DAY_CYCLE_SECONDS = 1200` in `shared/protocol.js`, where `0.0` = midnight, `0.25` = sunrise, `0.5` = noon, `0.75` = sunset).

## Acceptance Criteria
- Smoothly interpolates sun directional light angle/elevation, sun color, ambient/hemisphere tint, and sky/background clear color across dawn, day, warm sunset, and cool night.
- Controls directional shadow intensity/direction and dims shadows naturally at night.
- Toggles or ramps emissive glow on registered street lamps (`registerLamp(lightOrMesh)`) when `worldTime` is in night hours (`< 0.24` or `> 0.78`).
- Can run standalone offline (advancing `worldTime += dt / 1200`) OR snap/lerp smoothly to authoritative `serverWorldTime` from WebSocket snapshots.

## Files & Exported Contract
Create `game3d/day-night.js`:
- `export class DayNightController`:
  - `constructor({ scene, sunLight, ambientLight, renderer, cycleSeconds = 1200 })`
  - `registerLamp(meshOrLight)`
  - `setWorldTime(t)` (sync from server snapshot `worldTime`)
  - `update(dt)` (updates lights, background color, and registered street lamps; returns `{ worldTime, phase, isNight }`)

## Verification
```bash
bun build --external three game3d/day-night.js > /dev/null
```
(On Windows PowerShell: `bun build --external three game3d/day-night.js > $null`)
