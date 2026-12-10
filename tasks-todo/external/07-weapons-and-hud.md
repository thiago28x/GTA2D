# Task 07: Firearms, Weapon Wheel & Shooting Feedback

## Git Branch (Run First)
```bash
git checkout main && git checkout -b feat/weapons-and-hud
```
- **Do NOT commit to `main`.**
- **Allowed files:** `shared/weapons.js`, `game3d/weapon-wheel.js`, `game3d/shooting-fx.js`, `server/test/weapons.test.js`.

## Goal
Implement deterministic firearm definitions, ammo/cooldown/hitscan ray logic, a radial weapon wheel HUD overlay, and tactile shooting feedback (muzzle flash, hit markers, camera screen shake).

## Acceptance Criteria
- Weapons roster: `fists`, `pistol`, `smg`, `shotgun`, `rifle` with `damage`, `fireRate`, `range`, `spread`, `pellets`, `magSize`, `reloadSec`.
- Pure JS projectile/raycast helper in `shared/weapons.js` checks hits against target circles/AABBs (vehicles, NPCs, colliders) and enforces fire-rate cooldowns & ammo counts.
- `game3d/weapon-wheel.js` renders an interactive radial selector (hold `Tab` or `Q` to open, hover/click or number keys to switch).
- `game3d/shooting-fx.js` provides transient 3D muzzle flash, tracer lines, hit-marker reticle pop, and decaying screen-shake offset `{ offsetX, offsetY }`.

## Files & Exported Contract
1. `shared/weapons.js`:
   - `export const WEAPONS`
   - `export function createLoadout()`
   - `export function fireWeapon(loadout, weaponId, origin, aimHeading, targets, nowMs, rng)` -> `{ fired, hits, tracers, ammoLeft }`
   - `export function reloadWeapon(loadout, weaponId)`
2. `game3d/weapon-wheel.js`:
   - `export class WeaponWheelUI`: `{ open(), close(), select(weaponId), getSelected(), destroy() }`
3. `game3d/shooting-fx.js`:
   - `export class ShootingFxManager`: `{ spawnShot(origin, endPoint, hasHit), update(dt), getShakeOffset() }`
4. `server/test/weapons.test.js`:
   - Tests fire-rate cooldown gating, magazine depletion/reload, shotgun multi-pellet hits, and wall/building occlusion.

## Verification
```bash
bun test server/test/weapons.test.js
bun build --external three game3d/weapon-wheel.js game3d/shooting-fx.js > $null
```
