# Task 05: Road Traffic AI & Curved Intersection Turns

## Git Branch (Run First)
```bash
git checkout main && git checkout -b feat/road-traffic-ai
```
- **Do NOT commit to `main`.**
- **Allowed files:** `shared/traffic-ai.js`, `game3d/traffic-renderer.js`, `server/test/traffic-ai.test.js`.

## Goal
Simulate ambient road traffic driving along right-hand lane lines on the island's main S-curve boulevard, north/south roads, and cross streets (`CROSS_STREETS_X`), executing smooth curved intersection turns with random turn selection and basic car-following spacing.

## Acceptance Criteria
- Builds a directed lane graph from `shared/island-math.js` (`getMainRoadZ`, `getNorthRoadZ`, `SOUTH_ROAD_Z`, `CROSS_STREETS_X`).
- Vehicles stay in their lane offset, decelerate when another vehicle is directly ahead in the same lane, and traverse quadratic/cubic Bezier turn arcs at intersections instead of snapping 90°.
- Pure JS simulation in `shared/traffic-ai.js` so the server can run authoritative traffic later.

## Files & Exported Contract
1. `shared/traffic-ai.js`:
   - `export function buildRoadLaneGraph()` -> `{ nodes, lanes, intersections }`
   - `export function spawnTrafficFleet(count, graph, rng)` -> `vehicles[]`
   - `export function stepTraffic(vehicles, graph, dt, playerVehicles = [], rng = Math.random)`
2. `game3d/traffic-renderer.js`:
   - `export class TrafficRenderer`:
     - `constructor(scene)`
     - `sync(trafficVehicles)` (uses `buildCar` from `../cars3d/builders.js`, disposing removed meshes)
3. `server/test/traffic-ai.test.js`:
   - Verifies graph connectivity, lane travel without leaving `isOnLandOrBridge`, curved intersection turn completion, and headway braking behind slower cars.

## Verification
```bash
bun test server/test/traffic-ai.test.js
bun build --external three game3d/traffic-renderer.js > $null
```
