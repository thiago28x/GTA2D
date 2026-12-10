# Task 08: Mission System, Dialogue & Core Story Missions

## Git Branch (Run First)
```bash
git checkout main && git checkout -b feat/missions-engine
```
- **Do NOT commit to `main`.**
- **Allowed files:** `shared/missions.js`, `game3d/mission-ui.js`, `server/test/missions.test.js`.

## Goal
Build a data-driven mission & dialogue state machine with the 3 core Vice Key missions:
1. **Meet Brian** (contact intro + reach waypoint).
2. **Rent Collection** (chase and ram a fleeing ice-cream truck until its HP/compliance drops and collect payment).
3. **Seaplane Air-Drop** (pick up cargo at the marina, pilot/fly the seaplane over target drop zones, and drop crates that inherit the plane's horizontal momentum `(vx, vz)` while falling).

## Acceptance Criteria
- Pure JS mission engine in `shared/missions.js` tracks active mission id, current step index, dialogue queue, objective marker `{ x, z, label }`, fleeing target AI state, and falling air-drop crate kinematics (`crate.vx = plane.vx`, `crate.vz = plane.vz`, gravity `y`).
- Integrates cleanly with `store.saveMissionProgress(playerId, missionId, status, progress)` and `store.applyEconomyTx(...)` reward keys (idempotent reward key like `mission:${missionId}:${playerId}`).
- `game3d/mission-ui.js` renders dialogue subtitles, objective banner, and progress bar without touching `game3d/main.js`.

## Files & Exported Contract
1. `shared/missions.js`:
   - `export const MISSIONS` (definitions for `brian_intro`, `rent_collection`, `seaplane_airdrop`)
   - `export function createMissionRunner()`
   - `export function startMission(runner, missionId)`
   - `export function stepMission(runner, context, dt)` -> `{ status, objective, dialogue, events }`
   - `export function spawnAirDropCrate(planeState)` -> `{ x, y, z, vx, vy, vz }`
2. `game3d/mission-ui.js`:
   - `export class MissionHUD`: `{ update({ status, objective, dialogue }), destroy() }`
3. `server/test/missions.test.js`:
   - Tests full progression of `brian_intro`, `rent_collection` (ramming fleeing ice cream truck to completion), and `seaplane_airdrop` (verifying dropped cargo retains plane momentum and lands in drop zone).

## Verification
```bash
bun test server/test/missions.test.js
bun build --external three game3d/mission-ui.js > $null
```
