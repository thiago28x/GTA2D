# Night Worker ("Hooker") System

Current status of the implemented night-worker NPC mechanics. All simulation runs authoritatively on the server inside `NpcManager` (owned by `shared/police.js`) and syncs to clients over the existing pedestrian snapshot and `S2C.PLAYER_EVENT` channels.

---

## Status Summary

| Feature | Status |
| --- | --- |
| Night-only spawning & dawn despawn | Implemented |
| Zone & venue placement (clubs, parking, suspicious, poor area; never rich) | Implemented |
| Glam presets with purse & dress/mini-skirt | Implemented |
| Street names (`Kandy`, `Cherry`, `Peaches`, etc.) | Implemented |
| Night crowd reduced to 30% + shady presets prioritized | Implemented |
| Short idle curb patrol / pacing | Implemented |
| Honk / pull-up beckoning | Implemented |
| Car-class reactions (rejects on-foot, bikes, beaters, smoking/damaged, police) | Implemented |
| Ambient street lines & female voice cues | Implemented |
| Floating pixel-art heart particles while interacting (`beckon`) | Implemented |
| Dawn walk-off (instead of instant vanish when observed) | Implemented |
| Getting into the car / passenger seat | **Not implemented** |
| Cash payment / health boost ("Car Service") | **Not implemented** |
| Pimp / rival bodyguard or double-cross events | **Not implemented** |

---

## 1. Day/Night Schedule & Crowd Rules

Matches `game3d/day-night.js` world time (`[0, 1)`):
- **Night window**: `20:47` to `04:03` (`NIGHT_SUNSET_TIME = 1247 / 1440`, `NIGHT_SUNRISE_TIME = 243 / 1440`).
- **On entering night** (`syncNightWorkers(true)`):
  - Regular civilian population (excluding `night_worker`, `police_patrol`, `traffic_driver`) is reduced to **30%** (`NIGHT_CROWD_RATIO = 0.3`). The other 70% are shelved in `_shelvedDaytimeNpcs` so they are not ticked, hit, or sent in snapshots.
  - Prioritizes keeping existing shady/nightlife presets (`SHADY_NIGHT_PRESET_IDS`) and temporarily swaps any remaining daytime/normal presets (such as `beach_aunt`, `grandma_hat`, `heavy_tourist`, `bikini_*`) to shady presets, saving `_dayPresetId`.
  - Pauses `beachVacancies` repopulation during night.
  - Spawns night workers **on top** of the 30% cap (they do not count toward it).
- **On entering day** (`syncNightWorkers(false, observers)`):
  - Restores `_dayPresetId` and all shelved daytime civilians immediately.
  - Dead night workers and any night workers farther than `48m` from all observers are removed immediately.
  - Observed night workers transition into **Dawn Walk-Off** instead of vanishing on the spot.

---

## 2. Presets & Names

- **Presets (`NIGHT_WORKER_PRESET_IDS`)**:
  - `diva_noite` (Night Diva — dress, heels, glam makeup, purse)
  - `modelo_fashion` (Fashion Model — mini-skirt, heels, glam makeup, purse)
  - `garota_cidade` (City Girl — mini-skirt, crop top, purse)
- **Street names (`NIGHT_WORKER_NAMES`)**:
  - `Kandy`, `Cherry`, `Peaches`, `Bambi`, `Cinnamon`, `Angel`, `Luna`, `Roxy`, `Diamond`, `Lola`, `Trixie`, `Velvet`, `Sienna`, `Scarlet`, `Sugar`, `Misty`, `Jade`, `Ruby`.
  - Shown in the speech bubble header instead of the generic preset label.

---

## 3. Spawn Placement (`collectNightWorkerSpots`)

- **Venue priority**:
  1. **Clubs & bars**: `house:rh-club`, `house:midnightBar`, `house:neonBar`, `house:tikiBar`, `house:fishBar`, `house:rh-taproom`, `house:badCoconut`, `house:gatorGals`, `house:lastResort`.
  2. **Suspicious venues**: `house:rh-pawn`, `house:afterhoursCustoms`.
  3. **Parking lots**: `house:parkingSmall`, `house:parkingLarge`, `house:enclosedGaragePublic`.
  4. **Poor area sidewalks**: sidewalk nodes inside the `housing-budget` ("Poors") zone.
- **Hard exclusion**: Any spot inside `housing-rich` is strictly excluded (including venues like `parkingSmall`, `enclosedGaragePublic`, and `lastResort` on Vice Key).
- **Placement details**:
  - Offset in front of the building using `rotY`, snapping to a nearby non-rich sidewalk node within `14m` when available; otherwise pushed out of building colliders.
  - Must be on land/bridge with minimum spacing (`8m` between venues, `12m` for poor-area spots).
  - Caps: up to `10` venue spots and up to `4` poor-area spots.

On `vice-key-1.json`, this currently selects **13 spots**: 8 clubs/bars, 1 suspicious venue (`afterhoursCustoms`), 4 `housing-budget` sidewalks, and 0 `housing-rich` spots.

---

## 4. Routine & Interactions

### Short Idle Patrol / Pace
- Each night worker probes safe land/collider-free curb bounds (`±3.4m` perpendicular to `homeHeading`).
- Alternates between `idle` (`2.5–5.8s`, facing outward) and slow `pace` (`0.92–1.16 m/s`, `pose: "walk"`).
- Pauses pacing immediately when reacting to a player, then resumes after the player leaves.

### Honk / Pull-Up Beckoning & Car-Class Reactions
- **Horn sync**: `input.horn` flows from `game3d/main.js` (`H` key / mobile horn button, auto-cleared in `sfxHornStop()`) → `game3d/net.js` → `shared/protocol.js` (`sanitizeInput`) → `shared/room.js` (`player.honkTimer = 0.65s`).
- **Triggers**:
  - **Honk**: `<= 14m`, vehicle speed `<= 10 m/s`.
  - **Pull-up**: in vehicle, `<= 10m`, speed `<= 4.5 m/s`.
  - **On-foot approach**: `<= 5.5m` (always rejected).
  - **Release**: holds/refreshes for `4.0s` (`beckon`) or `3.2s` (`reject`), releasing when the player moves past `13.5m` or the timer expires.
- **Car-class rules (`classifyClientVehicle` / `evaluateNightWorkerApproach`)**:
  - **Reject (`pose: "reject"`)**:
    - `on_foot` — no vehicle
    - `bike` — `bicycle`, `bmxBike`, `scooter`, `harleyCruiser`, `dirtBike`, `sportBike`, `quadBike` (or category `bicycle` / `motorcycle`)
    - `beater` — cheap/junker IDs (`homerPinkSedan`, `flintstoneCar`, `chevette`, `unoMille`, `corsaWind`, `palio`, `golQuadrado`, `monza`, `brasilia`, `fiorino`, `logan`, `saveiro`, `kombi`, `astroNah`, `pityCruiser`, `golfCart`, `goKart`, `beachBuggy`, `tractor`, `forklift`, `garbageTruck`), `price <= 2500`, or smoking/burning/exploded/`hp < 35%`
    - `police` — police or `emergency` category vehicles
  - **Accept (`pose: "beckon"`)**:
    - `luxury` — category `exotic`, `hypercar`, `luxury`, `sports`, or `price >= 30000` (uses flirty luxury lines)
    - `standard` — all other accepted cars/SUVs/sedans
- **3D Poses (`npcs3d/builders.js`)**:
  - `beckon`: hip sway + right-arm wave (purse stays on the left arm).
  - `reject`: aloof lean back + right-arm palm-out wave-off + head shake.
- **Heart Particles (`game3d/npc-renderer.js`)**:
  - Floating pixel-art heart sprites (shared 16×16 nearest-filtered texture, tinted `#ff4f8b` / `#ff7aa8` / `#ff2f73`) spawn every `0.34s` above her head **only while `npc.pose === "beckon"`**. They rise, sway, fade out over `1.35s`, and dispose cleanly.

### Ambient Street Lines
- Passing within `11m` (while she is not in `beckon`/`reject`) emits a venue-tailored line (`club`, `suspicious`, `parking`, `poor_area`) via `S2C.PLAYER_EVENT` (`event: "night_worker_line"`).
- Cooldowns: `16–22s` per NPC for ambient lines, `8.5s` for reaction lines, `3.5s` per listener for non-direct lines. Direct `beckon`/`reject` reactions bypass the ambient listener cooldown.
- On the client, displays the line with her 3D portrait + street name in `#npcChatBubble` and plays a matching female voice cue (`greet` for accept/ambient/dawn, `near` for reject). Ambient/dawn lines do not overwrite an active manual `E`-talk bubble.

### Dawn Walk-Off
- When observed at dawn (`<= 48m` from any player), she sets `leavingForDawn = true` and enters `dawn_walk_off`.
- Emits one `dawn` farewell line if a player is within `14m`.
- Walks away from the closest observer along land at `1.35 m/s` (`pose: "walk"`).
- Despawns once `> 48m` from all observers or after `22s`.

---

## 5. Key Files

- [shared/night-workers.js](../shared/night-workers.js) — schedule, crowd ratio, shady presets, names, venue classifier, spot collector, vehicle-class rules, line banks, and room-side line emitter
- [shared/npc-manager.js](../shared/npc-manager.js) — `night_worker` routine, curb pacing, reactions, dawn walk-off, and `syncNightWorkers`
- [shared/police.js](../shared/police.js) — room integration, observer vehicle/honk snapshots, and line emitter flushing
- [shared/protocol.js](../shared/protocol.js) / [shared/room.js](../shared/room.js) / [game3d/net.js](../game3d/net.js) — `horn` input sync and `player.honkTimer`
- [npcs3d/builders.js](../npcs3d/builders.js) — `beckon` and `reject` poses
- [game3d/npc-renderer.js](../game3d/npc-renderer.js) — interaction-only floating heart particles
- [game3d/npc-chat.js](../game3d/npc-chat.js) / [game3d/main.js](../game3d/main.js) — street name speech bubbles, horn input binding, and voice cue playback
- [server/test/night-workers.test.js](../server/test/night-workers.test.js) — unit tests covering presets, night boundaries, Vice Key zones, 30% shady crowd cap, car-class rules, pacing, reactions, ambient lines, dawn walk-off, horn input, and line emitter
