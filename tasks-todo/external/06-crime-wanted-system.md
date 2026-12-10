# Task 06: Crime Points, Wanted Stars & Police Escalation

## Git Branch (Run First)
```bash
git checkout main && git checkout -b feat/crime-wanted-system
```
- **Do NOT commit to `main`.**
- **Allowed files:** `shared/crime-system.js`, `game3d/wanted-hud.js`, `server/test/crime-system.test.js`.

## Goal
Implement the crime points and 1–6 wanted star state machine: NPC vehicle ownership (stealing an owned parked/driven car triggers a felony), witness checks for street crimes, wanted star decay/blinking out of police sight, relentless 6-star pursuit, and police spawn/behavior escalation.

## Acceptance Criteria
- **Crime triggers:** stealing an NPC-owned car, punching/shooting a civilian within witness sightline (`witnessRadius`), or attacking police awards crime points that map cleanly to `stars` (`0`..`6`).
- **Cooldown & blinking:** when out of police line-of-sight/radius for `cooldownSec`, `blinking` becomes `true` and stars clear after `clearDelaySec` — **except at 6 stars**, where `blinking` never clears (`relentless = true`) until caught or dead.
- **Police escalation:**
  - `1 star`: patrol units chase and attempt `arrest` when the player is stationary/slow nearby.
  - `2–5 stars`: units escalate to `pursue_and_shoot` / roadblocks.
  - `6 stars`: relentless heavy response.

## Files & Exported Contract
1. `shared/crime-system.js`:
   - `export const CRIME_POINTS = { STEAL_OWNED_CAR: 100, ASSAULT_WITNESSED: 60, ASSAULT_POLICE: 150, VEHICLE_EXPLOSION: 120 }`
   - `export function createWantedState()`
   - `export function reportCrime(wantedState, crimeType, { hasWitness = true, isOwnedByNpc = true } = {})`
   - `export function stepWantedAndPolice(wantedState, playerState, policeUnits, dt)` -> `{ stars, blinking, busted, policeCommands }`
2. `game3d/wanted-hud.js`:
   - `export class WantedHud`: mounts top-right 6-star display with blinking CSS animation when evading.
3. `server/test/crime-system.test.js`:
   - Tests unwitnessed vs witnessed assault, NPC car theft felony, 1-star arrest of stationary player, star decay/clear out of sight, and 6-star non-clearing behavior.

## Verification
```bash
bun test server/test/crime-system.test.js
bun build --external three game3d/wanted-hud.js > $null
```
