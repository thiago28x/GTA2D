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


---

## 6. Proposed companion system (not implemented)

**Goal:** Go from a curbside wave to a ride, a relationship that survives another night, and a playable date. Build the three mechanics once. Enable them first for a small cast of adult night workers; adult beachgoers and other NPCs can opt in later without new seat, save, or date logic. Keep the current horn, pull-up, heart, reject, ambient, and dawn behaviors for everyone else. This is a social loop, not the unimplemented paid service or a prerequisite for story progress.

### What to reuse and what to add

| Piece | Current foundation | Proposed change |
| --- | --- | --- |
| Who can hang out | Night workers are spawned by `NpcManager`; street names currently come from spawn order. | Define a tiny authored companion roster (start with Kandy and Peaches), with an immutable contact ID, adult flag, preferred locations, and personality. Reference an authored region/venue anchor, not a spawn index, mesh, coordinate or display name. The same contact ID survives street rerolls, dawn and map edits; if her venue is removed, she is temporarily unavailable rather than remapped to another NPC. |
| Who remembers you | [NpcService](../shared/npc-service.js), [relationship rules](../shared/npc-relationship.js), and the existing [NPC relationships table](../server/db/migrations/006_npc_relationships.sql) already support private, per-player named NPC progress. NpcService currently admits registry NPC IDs only. | Extend the lookup/load/contact path to recognize opted-in companion IDs and reuse the existing store. Leave named story NPC behavior and existing saved rows unchanged; do not add a second relationship database. |
| Who is in the car | [VehicleRegistry](../shared/vehicle-registry.js) tracks a driver, not a general passenger roster. [Rider configs](../shared/rider-config.js) provide vehicle-local seat poses. | Add one supported front-passenger slot, with a fitted seat and door-side anchor per supported model. Start with a short allowlist of ordinary cars, not every cabin, bike, boat or aircraft. Keep normal driver enter/exit semantics. |
| What the player sees | [Night worker dialogue](../shared/night-workers.js), [NPC chat](../game3d/npc-chat.js), shared room/snapshots and existing [mission route UI](../game3d/mission-road-route.js). | Add a localized contextual prompt, optional route pin, and passenger presence for nearby viewers. Keep offers, relationship stats, memories and date results private to the player. Render seated NPCs from the vehicle pose, not from a second simulated pedestrian. |

**Module boundary:** A room-side companion coordinator owns temporary offers, seats and outings. NPC-specific adapters decide when and how to offer an interaction and supply personality/dialogue/destination choices. The night-worker adapter reuses her existing approach and car-class checks; a future beach adapter can offer an on-foot conversation or a meetup instead. Both use the same boarding, relationship and date rules. Attach the feature to explicit contact IDs, not a whole population category.

### 1. Passenger pickup and drop-off

- A beckon signals interest, not automatic boarding. While stopped nearby in an eligible healthy car, with a clear passenger door and empty fitted seat, show **Invite for a ride** (same contextual interaction on desktop and touch). An accepted invitation locks the NPC and reserves the seat together on the authoritative room tick. A second player or repeated press gets no second passenger, no extra reward and no duplicate NPC.
- Keep the visible flow short: **curbside → boarding → riding → drop-off**. Play a brief step-in at the authored door anchor and a seat pose instead of long-range pathfinding or a physics shove. If the car moves early, the door is blocked, either party cancels, or boarding times out, release both claims and return her to a safe curb. Revalidate before settling into the seat.
- Give her one optional nearby drop-off request and a few rate-limited reactions to clear events, such as a smooth stretch of driving or a hard collision. Kandy likes a steady ride; Peaches likes a scenic detour. Let either ask to end the ride without creating a combat or chase mechanic. Finishing builds trust and affection, not cash or health.
- Drop off only after stopping on safe land beside a clear pedestrian exit anchor. If blocked, show **Find a safe place to stop**; never spawn her in traffic, water or a wall. Dawn stops new offers but does not erase an occupied passenger. Finish at a safe stop or expire after a short grace period. On disconnect, driver exit, vehicle loss/wreck, death/respawn, room change or expiry, end the outing cleanly, release both claims, and restore her at a safe authored anchor if the room can still render her. Otherwise retire the visual cleanly. No abandoned seat or orphan NPC can survive restart.

### 2. Relationships that persist

- Reuse the existing per-player relationship state. For this first cast, drive behavior with **affection**, **trust**, and one compact recent-memory tag such as `first_ride`, `safe_dropoff` or `diner_date`. Reuse the existing stage rules where possible; a date invitation requires enough trust plus a completed ride, not a separate romance stat or a gift purchase.
- Small gains come from a completed outing, not from honking or cycling buttons. Store one authoritative completion per outing with ordered writes for that player/contact key so a retry or reconnect cannot double-count or replace newer progress. Cancellation, interruptions, and declined invitations do not erase progress. No offline decay, chores or daily streak.
- A returning player gets a context line about the last shared activity. Other players' history never affects it. SQL holds finished progress only; in-flight seats and outings stay in the room and are not resumed after reconnect. For the existing solo loopback ([solo.js](../game3d/solo.js)), add a save adapter scoped to the local solo profile to preserve progress across reloads; do not sync solo changes into a live account. Until that adapter is in place, solo progress is session-only.

### 3. Dates without cutscenes

- Start with **two authored Vice Key outings**: order at a diner counter and sit at the beach lookout. Build them from the same data shape: venue ID, meeting anchor, interaction prompt, completion condition, and dialogue keys. An invited NPC can ride along in a supported car or meet the player at the venue. For the diner, end the ride at the curb and use a marked table/counter spot inside; don't pathfind the NPC through the street and door or create two copies.
- On arrival, complete one ordinary activity (order at the counter or sit together at the lookout). The room verifies the correct venue, player and contact, then records progress once and returns both to normal play. Optional date routing must not overwrite or advance story objectives; cancellation clears only the date marker. An unavailable venue offers a different outing or a clean cancellation, not a stuck objective.
- Later, add a bar booth or sunset meetup by authoring anchors and lines. A yacht date can start with a **docked** boat activity; moving-yacht passenger support waits for safe water boarding/disembarking and a fitted seat. No bespoke cutscene, continuously simulated dating schedule, or cross-island travel in the first release.

### Example dialogue and UI copy

| Trigger | English | Português (Brasil) | Español |
| --- | --- | --- | --- |
| Kandy, invites you to offer a ride | Nice ride. Got room for one more? | Carrão. Tem lugar pra mais uma? | Bonito auto. ¿Hay sitio para una más? |
| Peaches, agrees to board | Shotgun. And I pick the radio. | Vou na frente. E eu escolho a rádio. | Voy de copiloto. Y yo elijo la emisora. |
| NPC declines today | Not tonight, hon. Maybe another time. | Hoje não, amor. Quem sabe outro dia. | Hoy no, cariño. Quizá otro día. |
| NPC, before boarding | Hold still a second. I’m getting in. | Para um segundinho. Tô entrando. | No te muevas un segundo. Ya subo. |
| Kandy, after a smooth ride | Look at you. Not a single curb. | Olha só. Não subiu em nenhuma calçada. | Mira nada más. No te subiste ni a una acera. |
| Peaches, after a hard bump | I said shotgun, not crash test dummy! | Eu disse que ia de carona, não que era boneca de teste! | ¡Dije que iba de copiloto, no que era un maniquí de pruebas! |
| NPC asks for drop-off | Drop me by the diner, would you? | Me deixa perto da lanchonete? | ¿Me dejas cerca del restaurante? |
| Kandy, goodbye at safe curb | Thanks for the ride. See you around. | Valeu pela carona. A gente se vê. | Gracias por traerme. Nos vemos. |
| Kandy, greeting after a previous ride | Hey, I remember you. Thanks for the lift last time. | Ei, lembro de você. Valeu pela carona da outra vez. | Oye, me acuerdo de ti. Gracias por llevarme la otra vez. |
| Peaches, suggests a date | Let’s get fries. The beach can wait. | Bora comer batata frita. A praia pode esperar. | Vamos por unas papas fritas. La playa puede esperar. |
| NPC, finishing the beach date | Not a bad view. The ocean’s pretty good, too. | Até que a vista é boa. E o mar também é bonito. | Nada mal la vista. El mar también está bonito. |
| Player action | Invite for a ride | Convidar pra dar uma volta | Invitar a dar una vuelta |
| Player action | Ask on a date | Convidar pra um encontro | Invitar a una cita |
| Player action | End outing | Encerrar o passeio | Terminar la salida |
| Safety prompt | Find a safe place to stop | Procure um lugar seguro pra parar | Busca un lugar seguro para parar |
| Busy or invalid seat | Passenger seat unavailable | Banco do passageiro indisponível | Asiento del copiloto no disponible |

Use locale keys for **every** new UI string, dialogue variant, memory label, and failure reason. Author English, PT-BR and Spanish in the same change, using the current locale system and preserving placeholders. Persist memory tags, not rendered prose, so contacts can switch language without stale text. Reuse existing voice cues for greetings and reactions; no recorded lines needed.

### Build order and release checks

1. **One ride:** two opted-in contacts, a few fitted cars, real boarding/seated pose, a contextual drop-off, and cleanup. Check what the driver and a nearby second player see, especially when two players invite the same NPC and when the vehicle breaks or the driver disconnects.
2. **Memory:** reconnect, relaunch solo, return the next night, and check that the same NPC remembers the correct player. Verify no double awards on retries, no impact to story NPCs and no permanent penalty on cancellation.
3. **Two dates:** playable diner and beach outings, with a meetup fallback and simple result. Verify desktop and touch prompts in English, PT-BR and Spanish. Finish this slice before connecting beachgoers or adding venue types.

Budget for at most one live outing per player and one rider per supported car. Keep only active outings ticking, choose from authored anchors rather than free-roaming AI, and reuse the existing NPC and vehicle update flow. No background simulation for saved relationships.
