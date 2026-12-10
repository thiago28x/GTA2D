# Task 03: Extended Vehicle Catalog, Plane & Fun Suspension

## Git Branch (Run First)
```bash
git checkout main && git checkout -b feat/vehicle-roster-suspension
```
- **Do NOT commit to `main`.**
- **Allowed files:** `shared/vehicle-catalog.js`, `game3d/suspension.js`, `cars3d/extra-vehicles.js`, `server/test/vehicle-catalog.test.js`.

## Goal
Expand the vehicle roster from regular traffic up to a Bugatti-class hypercar, police cruiser, and seaplane, and add a fun spring-damped visual suspension module (body roll on steering, pitch on acceleration/braking).

## Acceptance Criteria
- Catalog defines specs compatible with `stepVehicle(..., spec)` from `shared/vehicle-physics.js`: regular traffic (`hatchback`, `sedan`, `taxi`, `iceCreamTruck`), `policeCruiser`, `hypercar` (Bugatti-style), and `seaplane` (with takeoff speed & altitude behavior metadata).
- Randomized model/palette picker supports rarer spawn weights for nicer cars (matching driveways/parking lots).
- Suspension module computes damped body `pitch`, `roll`, and vertical `bounce` from throttle/steer/speed delta without altering server-authoritative planar `(x, z)` physics.
- `cars3d/extra-vehicles.js` builds pixel-art 3D meshes for `hypercar`, `policeCruiser`, `iceCreamTruck`, and `seaplane` using the existing `buildCar` / `createWorldBox` / `createPixelMaterial` style.

## Files & Exported Contract
1. `shared/vehicle-catalog.js`:
   - `export const VEHICLE_SPECS` (map of `id -> { id, category, rarityWeight, maxSpeed, reverseMax, accel, brakeDecel, drag, turnRate, radius, palettes }`)
   - `export function getVehicleSpec(id)`
   - `export function pickWeightedVehicle(rng = Math.random)` -> `{ modelId, colorHex }`
2. `game3d/suspension.js`:
   - `export class VehicleSuspension`:
     - `constructor(opts)`
     - `update(dt, { speed, prevSpeed, steer, throttle, brake })` -> `{ pitch, roll, bounceY }`
     - `applyToMesh(meshGroup)`
3. `cars3d/extra-vehicles.js`:
   - `export function buildExtraVehicle(id, { color, forwardAxis = "z" })` -> `{ group, meta, dispose }`
4. `server/test/vehicle-catalog.test.js`:
   - Tests rarity distribution, valid physics fields for all specs, and `stepVehicle` compatibility.

## Verification
```bash
bun test server/test/vehicle-catalog.test.js
bun build --external three cars3d/extra-vehicles.js game3d/suspension.js > $null
```
