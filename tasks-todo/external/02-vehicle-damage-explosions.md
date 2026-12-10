# Task 02: Vehicle Damage, Fire & Chain-Reaction Explosions

## Git Branch (Run First)
```bash
git checkout main && git checkout -b feat/vehicle-damage
```
- **Do NOT commit to `main`.**
- **Allowed files:** `shared/vehicle-damage.js`, `game3d/vfx-damage.js`, `server/test/vehicle-damage.test.js`.

## Goal
Add deterministic vehicle damage progression (usable both on the Bun server and client) plus lightweight Three.js particle/VFX rendering for smoke, flames, and explosions.

## Acceptance Criteria
- Vehicles start at `maxHp = 100`. Impacts above a minimum relative speed threshold reduce `hp` proportionally.
- **Thresholds:**
  - `hp <= 55`: `smoke` state, top speed multiplier reduced (e.g. `0.78`).
  - `hp <= 25`: `heavy_smoke` state, top speed multiplier reduced (e.g. `0.58`).
  - `hp <= 0`: `burning` state for ~`2.5s` before `detonate()`, turning into `wrecked` (`speed = 0`, immobilized).
- **Chain reactions:** Detonating a vehicle applies radial blast damage (e.g. radius `10m`, falloff damage) to nearby vehicles, igniting or detonating adjacent cars.

## Files & Exported Contract
1. `shared/vehicle-damage.js` (pure JS, no Three.js):
   - `export function createDamageState(maxHp = 100)` -> `{ hp, maxHp, stage, burnTimer, exploded }`
   - `export function applyImpactDamage(vehicle, impactSpeed)` -> returns `{ damaged, hpLost, stage }`
   - `export function stepDamageAndExplosions(vehicles, dt)` -> updates burn timers, triggers detonations, propagates radial chain-reaction damage, and returns `events` array (`[{ type: "exploded", id, x, z, affectedIds }]`).
2. `game3d/vfx-damage.js` (Three.js):
   - `export class DamageVfxManager`:
     - `constructor(scene)`
     - `syncVehicles(vehicles)` (spawns/updates low-poly smoke puffs, fire cubes, and expanding explosion spheres)
     - `triggerExplosion(x, z)`
     - `update(dt)`
3. `server/test/vehicle-damage.test.js`:
   - `bun:test` tests covering impact threshold, slowdown stages, burn-to-explosion transition, and multi-car chain reaction.

## Verification
```bash
bun test server/test/vehicle-damage.test.js
bun build --external three game3d/vfx-damage.js > $null
```
