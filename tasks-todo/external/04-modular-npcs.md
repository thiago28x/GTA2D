# Task 04: Modular Townspeople & Sidewalk/Dodge NPC AI

## Git Branch (Run First)
```bash
git checkout main && git checkout -b feat/modular-npcs
```
- **Do NOT commit to `main`.**
- **Allowed files:** `shared/npc-ai.js`, `game3d/npc-builder.js`, `server/test/npc-ai.test.js`.

## Goal
Create modular pixel-art 3D townspeople (base body + outfit colors + head/accessory attachments) and deterministic pedestrian AI that walks sidewalks/crosswalks/doorways and dodges approaching vehicles.

## Acceptance Criteria
- `game3d/npc-builder.js` composes lightweight pixel-art 3D NPCs from base body types, outfit palettes, and head accessories (`hair`, `cap`, `sunHat`, `sunglasses`).
- `shared/npc-ai.js` runs pure-JS pedestrian waypoints along island sidewalks/crosswalks (`shared/island-math.js` road coordinates) and switches to a `dodge` burst away from nearby moving vehicles when a car approaches within a danger cone.
- Supports simple single-task states: `walk`, `cross`, `dodge`, `flee`, `downed`.

## Files & Exported Contract
1. `shared/npc-ai.js`:
   - `export function createPedestrianNetwork()` (generates sidewalk/crosswalk graph nodes/edges using `CROSS_STREETS_X`, `getMainRoadZ`, `NORTH_ROAD_Z`, `SOUTH_ROAD_Z`)
   - `export function createNpc({ id, x, z, appearance })`
   - `export function stepNpcs(npcs, vehicles, dt, network)` (updates positions, headings, and dodge/flee transitions)
2. `game3d/npc-builder.js`:
   - `export const NPC_ACCESSORIES = ["none", "hair", "cap", "sunHat", "sunglasses"]`
   - `export function buildNpcMesh(appearance)` -> `{ group, setWalkPhase(t), dispose() }`
3. `server/test/npc-ai.test.js`:
   - Tests waypoint progression along sidewalks and vehicle-dodge reaction when a fast car approaches.

## Verification
```bash
bun test server/test/npc-ai.test.js
bun build --external three game3d/npc-builder.js > $null
```
