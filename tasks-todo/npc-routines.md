# NPC Routines — To-Do & External Hand-Off Backlog

> **Purpose:** Catalog of NPC routines for the simple NPC Manager on the coastal island.
> - **Phase 1 (Core GTA Feel)** lists the highest-impact routines to build first.
> - **Backlog (Hand-Off Ready)** lists all remaining routines with inline comments/notes so any routine can be handed off to another model or parallel branch cleanly.
>
> **Legend:** `[-]` To-Do | `[~]` In Progress | `[✅]` Done

---

## Architecture Notes for Model Hand-Offs

<!--
HAND-OFF CONTEXT FOR EXTERNAL MODELS:
- Existing citizen visuals & presets: `npcs3d/presets.js` (34 coastal presets), `npcs3d/archetypes.js`, `npcs3d/builders.js`
- Island road/sidewalk math: `shared/island-math.js` (`CROSS_STREETS_X`, `getMainRoadZ`, `NORTH_ROAD_Z`, `SOUTH_ROAD_Z`)
- Existing road traffic AI: `shared/traffic-ai.js`
- World lots, driveways, parking lots, buildings, picnic tables: `game3d/world.js`
- Day/night cycle clock: `game3d/day-night.js`
- Related task brief: `tasks-todo/external/04-modular-npcs.md`

DESIGN PATTERN FOR PLUGGABLE ROUTINES:
- Core manager & registry implemented in `shared/npc-manager.js` (`NpcManager`, `ROUTINE_REGISTRY`, `registerRoutine`).
- 3D renderer implemented in `game3d/npc-renderer.js` (`NpcRenderer`) and wired in `game3d/main.js`.
- Keep each new routine as a small, self-contained state machine / behavior definition registered via `registerRoutine(def)`.
- Standard routine contract: `{ id, label, weight, allowedPresets, create(npc, ctx), step(npc, dt, ctx), onInterrupt(npc, event, ctx) }`.
- Every routine should gracefully yield to reactive interruptions (car stolen, near-miss dodge, flee) without leaving orphan references to vehicles or POIs.
- Always work on a dedicated branch (e.g. `feat/npc-routine-<name>`) and add unit tests under `server/test/`.
-->

---

## Phase 1 — Core Iconic GTA Set (Pick & Build First)

These 5 routines give the strongest classic GTA sandbox feel right away with minimal complexity:

- [✅] **Sidewalk Stroll & Crosswalk Wander** (`stroll` in `shared/npc-manager.js`)
  - Walk along island sidewalks, pause briefly at corners, and cross at cross streets (`CROSS_STREETS_X`) to keep streets visibly populated.
  - *Why it's iconic:* The baseline living-city pulse of every GTA game.
- [✅] **Drive to Store & Buy Something (Car Ownership Loop)** (`drive_to_store` in `shared/npc-manager.js`)
  - Leave a residential lot → walk to a driveway/parked car → drive to a `commercialHall` or `roadsideStand` → park → walk to the doorway/counter, pause (buying) → return to car and drive back.
  - *Why it's iconic:* Connects pedestrians to parked/driven cars (making carjacking feel real and feeding directly into vehicle ownership & crime/wanted systems).
- [✅] **Local Police Patrol (Foot & Cruiser)** (`police_patrol` foot patrol in `shared/npc-manager.js`; cruiser patrol remains optional follow-up)
  - Police presets (`police_officer`, `police_sgt`) patrol the main commercial strip on foot or cruise island roads in a car, pausing periodically at intersections or parking lots.
  - *Why it's iconic:* Instant GTA presence on the streets and natural staging for future wanted-star pursuits.
- [✅] **Reactive Interruptions (Near-Miss Dodge, Honk & Car-Stolen Reaction)** (`dodge` & `car_stolen` in `shared/npc-manager.js`)
  - Step/dive aside or speed up when a vehicle approaches closely or honks; if the player steals their parked/active car, react (shout/pause/chase briefly or flee) and fall back to walking.
  - *Why it's iconic:* Makes the world react directly to player chaos.
- [✅] **Street Chat / Corner Loitering** (`stroll` opportunistic `chat` & corner `pause` in `shared/npc-manager.js`)
  - Two passing pedestrians occasionally stop facing each other for 5–15 seconds before continuing; others lean/linger near storefronts or curbs.
  - *Why it's iconic:* Breaks up robotic "everyone walking in straight lines" movement.

---

## Phase 2 — Everyday Errands & Commutes (Hand-Off Backlog)

<!-- HAND-OFF NOTE: Uses building POI tags (`residential`, `commercialHall`, `roadsideStand`) and `drivewaySpots` / `parkingLotSpots` from `game3d/world.js`. -->

- [-] **Quick Foot Errand**
  - Walk from a nearby house/porch to a `roadsideStand` or `commercialHall`, pause at the counter/door (optional small bag/emote), then walk back home.
  - <!-- Hand-off: Pure pedestrian pathing; no vehicle claiming required. Good starter task for a smaller/faster model. -->
- [-] **Work Shift Commute**
  - Morning drive or walk from a residential lot (`bungalow`, `stiltHouse`, `mobileHome`) to a commercial lot → stay on shift (inside or taking occasional breaks outside) → commute home at dusk.
  - <!-- Hand-off: Hook into `day-night.js` normalized time windows (`morning`, `evening`). -->
- [-] **Window Shopping / Storefront Browsing**
  - Walk along the main road commercial strip, stopping 3–6 seconds in front of 2–3 commercial buildings or roadside stands before looping back.
  - <!-- Hand-off: Pure waypoint sequence over commercial POI frontages. -->

---

## Phase 3 — Coastal & Island Life (Hand-Off Backlog)

<!-- HAND-OFF NOTE: Uses waterfront bounds (`getIslandBoundsZ`), sand/beach zones, picnic tables (`createPicnicTable`), and porches/yards. -->

- [-] **Beach & Waterfront Hangout**
  - Walk (or drive and park near the shore) to the waterfront/sand, face the ocean or stroll along the shoreline, then head back.
  - <!-- Hand-off: Great match for `beach_surfer`, `lifeguard_ray`, `beach_aunt`, `swimmer_max`, `coral_breeze` presets. -->
- [-] **Picnic / Lunch Break**
  - Walk from a nearby building to an unoccupied picnic table, linger for 15–30 seconds, then return or move on.
  - <!-- Hand-off: Export picnic table coordinates as POIs from `game3d/world.js` so NPCs can reserve a spot. -->
- [-] **Porch / Yard Loitering**
  - Step out of a house, walk around the yard/driveway (checking a parked car or standing near the fence/trash can), then return inside.
  - <!-- Hand-off: Keeps residential back-streets alive without heavy traffic cost. -->
- [-] **Island Sightseeing (Tourist Cruise)**
  - Drive slowly along the coastal loop and cross streets, pull over near scenic waterfronts or stands, step out to look around, then hop back in and continue.
  - <!-- Hand-off: Uses `heavy_tourist`, `resort_sunhat`, `tropical_dad`, `golfer_pro` presets. -->

---

## Phase 4 — Role-Based Archetype Routines (Hand-Off Backlog)

<!-- HAND-OFF NOTE: Match routine eligibility via `preset.id` from `npcs3d/presets.js`. Each role can be implemented independently in its own module. -->

- [-] **Coastal Jogger**
  - Run a continuous loop along the North/South waterfront roads, occasionally slowing to a walk to catch breath.
  - <!-- Hand-off: Preset `jogger_woman` (or any athletic preset). Needs a `jog` speed multiplier and faster walk-cycle phase. -->
- [-] **Island Postman / Local Delivery**
  - Walk or drive between 3–5 residential houses in sequence, pausing briefly at each front yard/curb before moving to the next.
  - <!-- Hand-off: Preset `postman_al`. Simple multi-stop residential POI route. -->
- [-] **Marina Fisherman / Lifeguard Shift**
  - Hang out near the waterfront/pier, walk short segments along the shore, and periodically walk to a roadside stand for a break.
  - <!-- Hand-off: Presets `marina_fisher`, `lifeguard_ray`, `dock_worker`, `sailor_girl`. -->
- [-] **Diner Waitress / Barista / Shop Clerk Break**
  - Stay anchored near a `commercialHall`, occasionally step outside to a nearby trash can or picnic table for a short break, then return inside.
  - <!-- Hand-off: Presets `diner_waitress`, `barista_girl`, `chef_heavy`, `pawn_clerk`. -->

---

## Phase 5 — Ambient Micro-Behaviors & Day/Night Rhythm (Hand-Off Backlog)

<!-- HAND-OFF NOTE: Day/night weighting should be a simple schedule table mapping time-of-day buckets to routine spawn weights and active NPC cap. -->

- [-] **Waiting for a Ride / Curb Check**
  - Stand near a curb or parking lot looking around for 10–20 seconds before either walking away or getting into a parked/arriving car.
- [-] **Day / Night Routine Schedule Weights**
  - **Morning:** Higher weight for joggers, commuters leaving driveways, and stands opening.
  - **Midday:** Peak sidewalk traffic, store errands, beachgoers, and picnic breaks.
  - **Evening / Sunset:** Commuters returning home, waterfront sunset hangouts.
  - **Night:** Lower pedestrian cap; higher weight for `night_clubber` / `retro_rocker` / `biker_heavy` near commercial strips, cruising cars, and police patrols.
  - <!-- Hand-off: Read clock phase from `game3d/day-night.js` (or server `worldTime`) and adjust routine picker weights smoothly. -->
