# Mission System — Deep Design & Implementation Plan

**Project:** Vice Key / Turbo Vice (3D pixel coastal driving sandbox)
**Status:** Documentation only. No implementation is included in this document.
**Scope:** A modular, data-driven mission system that supports dialogue, quest-giver interaction, sequential and branching objectives, chase/ram, pickup/delivery, and vehicle-specific mechanics, and that can grow to **30+ missions with little or no engine changes**.
**Companion document:** `docs/mission-content-plan.md` (recipe book + the 30-mission content index + authoring workflow).

> All JSON snippets below are **illustrative data contracts**, not implementation code. They describe the shape of content files and the public module interfaces that a later implementation must honor.

---

## 1. Purpose and what "easy to create 30 missions" means

The system must separate **mechanics** (written once, in the engine and objective modules) from **content** (written many times, as mission data). Creating a new mission after the framework exists should mean:

1. Copy a recipe/template from the companion document.
2. Fill in a single mission definition (data): giver, steps, anchors, text, rewards.
3. Run a validator and a generated golden-journey test.
4. Playtest.

A concrete success target for the finished framework:

- **90% of the 30 missions require zero engine changes** — they are pure data using already-implemented objective types.
- **A new objective type is only added when data genuinely cannot express the gameplay**, and it follows a fixed plugin contract with its own tests and docs.
- **Every mission is reproducible from data + a seeded input trace**, in solo mode and on the server.
- **No mission ID, NPC name, coordinate, dialogue line, or reward amount is hardcoded in engine code.**

This mirrors the modular approach described in the reference video: a central handler owns dialogue UI and a sequential list of modular objective types; quest givers are story NPCs; and gameplay is assembled from reusable modules (waypoints/doors, chase + vehicle-health checks, pickup/delivery, and plane-specific steering + momentum-based drops). This plan expands that shape into a production-grade contract for a browser/Three.js + Bun server project.

---

## 2. Current project state and constraints (grounded in this repository)

The plan is written against the code that actually exists here:

- **Browser game:** `game.html` is the entry point; `game3d/main.js` owns the frame loop, camera, minimap, input, and multiplayer client. On-foot movement/vehicle entry (`game3d/player.js`, `shared/player-physics.js`) is in-progress work and is treated as a dependency, not a guarantee.
- **HUD shell:** `game.html` already has HUD regions and an `interactPrompt` element used by the in-progress vehicle-entry prompt. Mission UI must reuse this shell without taking ownership of `main.js`.
- **Rendering:** Three.js with pixel-art low-res rendering. Mission logic must not import Three.js.
- **Server:** `server/world/room.js` (`GameRoom`) is authoritative for connected player vehicles at 20 Hz, uses `shared/vehicle-physics.js`, a spatial grid, and 15 Hz snapshots. It has no missions, NPCs, traffic, police, or items today.
- **Shared pure modules:** `shared/protocol.js`, `shared/vehicle-physics.js`, `shared/player-physics.js`, `shared/traffic-ai.js`, `shared/island-math.js`, `shared/spatial-grid.js`. The mission engine belongs in this family: pure JS, fixed-step, Three-free.
- **Persistence:** `server/db/store.js` already exposes `saveMissionProgress`, `getMissionProgress`, and idempotent `applyEconomyTx`. `server/db/schema.sql` already has mission progress and economy ledger tables. Rewards must use an idempotency key such as `mission:${missionId}:${playerId}`.
- **Protocol:** `C2S` currently has join/input/ping/chat; `S2C` has welcome/snapshot/pong/error/chat. Mission messages must be added deliberately and versioned (`PROTOCOL_VERSION` exists).
- **Data:** `data/storyline-npcs.json` already defines 24 NPCs with `id`, `role`, `questHook`, `personality`, `catchphrase`, and avatar paths. It is the natural source for dialogue speakers and quest givers. `data/weapons.json` exists; there is no mission catalog or anchor registry yet.
- **Existing task contract:** `tasks-todo/external/08-missions-engine.md` fixes the first slice's public surface: `shared/missions.js` exporting `MISSIONS`, `createMissionRunner`, `startMission`, `stepMission`, `spawnAirDropCrate`, plus `game3d/mission-ui.js` exporting `MissionHUD` with `update({status, objective, dialogue})` / `destroy()`, and `server/test/missions.test.js`. This plan **preserves that surface as a thin public façade** and puts the scalable machinery behind it.
- **Related planned systems** that missions depend on: vehicle damage/explosions (Task 02), vehicle catalog and plane (Task 03), modular NPCs (Task 04), crime/wanted (Task 06), weapons/HUD (Task 07). The mission engine must degrade gracefully when a dependency is missing (feature flags + debug event injection), not fake it.
- **Naming inconsistency to resolve:** README/`roomId` use **Vice Key**, while `storyline-npcs.json` says `game: "Turbo Vice"`. The brief's "Brian" corresponds to data NPC **Redban** (parody of Brian Heder). Decide canonical naming before locking content text.

---

## 3. Design principles

1. **Data is content; code is mechanics.** Mission definitions live in data files. The engine knows objective *types*, never mission IDs.
2. **A plugin registry is the scaling lever.** Each objective type implements one small contract. 30 missions are assembled from ~12–15 types.
3. **One rules implementation, two hosts.** A pure shared runner runs identically in the browser (solo) and on the server (online), with host-specific adapters providing world data.
4. **Explicit state machines.** Mission, step, and dialogue states are enumerations with legal transitions; no combinations of loose booleans.
5. **Server authority online.** Clients request actions and render results; only the server declares a step complete, a reward granted, or a mission failed.
6. **Stable identities.** NPCs, doors, vehicles, items, crates, and drop zones referenced by missions have IDs independent of mesh names or array indices. Missions reference **semantic anchors**, never raw coordinates.
7. **Composability.** Steps are sequential by default, with optional gates, branches, parallel tracks, and repeat/counter wrappers.
8. **Determinism and testability.** Fixed `dt`, seeded randomness, and scripted world-event traces. Every mission gets a generated golden test.
9. **Idempotent rewards and durable progress.** Rewards go through the existing ledger once; progress is saved at step boundaries, not per tick.
10. **Progressive disclosure.** Early missions introduce one mechanic at a time; later missions recombine them. Content difficulty comes from parameters, not new code.
11. **No engine-owned strings.** All player-facing text is a key resolved against a text bundle; NPC avatars come from `storyline-npcs.json`.

---

## 4. Target module map

Proposed layout (keeping the Task 08 façade intact):

| Area | Proposed location | Responsibility |
|---|---|---|
| Public façade | `shared/missions.js` | Re-exports the engine API and `MISSIONS` catalog; includes `spawnAirDropCrate`. Keeps Task 08 imports working. |
| Core runner | `shared/mission-system/runner.js` | Mission/step/dialogue state machines, tick order, transitions, event outbox. |
| Objective registry | `shared/mission-system/registry.js` | Type registration, schema lookup, factory dispatch. |
| Objective modules | `shared/mission-system/objectives/*.js` | One module per objective type (waypoint, interact, knock, chase, ram, pickup, deliver, plane drop, etc.). |
| Conditions/gates | `shared/mission-system/conditions.js` | Unlock and gate predicates (flags, money, time-of-day, vehicle model, mission history). |
| Events | `shared/mission-system/events.js` | Normalized event names and payload shapes emitted by the runner. |
| Schema + validation | `shared/mission-system/schema.js`, `tools/validate-missions.js` | Data contract and static validation (spec only in this phase). |
| Content | `data/missions/*.json`, `data/mission-anchors.json`, `data/mission-text/*.json` | Mission definitions, semantic world anchors, localized text. |
| Browser adapter | `game3d/mission-client.js` | Feeds local world state/events into the runner; applies runner events to UI/world. |
| Browser UI | `game3d/mission-ui.js` | `MissionHUD`: dialogue, objective banner, progress, choices, log, notifications. |
| World markers | `game3d/mission-world.js` | Waypoint marker, entity visuals, drop-zone decorations (the only place that imports Three.js). |
| Server runtime | `server/mission-runtime.js` | Server-side runner ownership, validation of client mission actions, reward/persistence side effects. |
| Protocol | `shared/protocol.js` | New `C2S`/`S2C` mission message types and sanitizers. |
| Tests | `server/test/missions.test.js`, `server/test/mission-*.test.js` | Runner, per-objective, golden journeys, schema/graph validation, room integration. |

**Hard boundary:** nothing under `shared/mission-system/` or `shared/missions.js` may import Three.js, DOM, `Bun`, or server modules. Browser and server both import the same pure code.

---

## 5. Mission definition data contract (illustrative)

A mission is one self-contained data record. It references anchors and NPC IDs instead of coordinates/names. Fields below are the proposed canonical schema.

```json
{
  "id": "rent_collection",
  "version": 1,
  "index": 6,
  "chapter": "keys_and_contacts",
  "titleKey": "missions.rent_collection.title",
  "giver": { "npcId": "redban", "anchor": "redban_dock" },
  "unlock": {
    "requires": ["brian_intro"],
    "flags": [],
    "minMoney": 0,
    "timeWindow": null
  },
  "briefing": [
    { "speaker": "redban", "lineKey": "missions.rent_collection.brief.1" },
    { "speaker": "player", "lineKey": "missions.rent_collection.brief.2" }
  ],
  "steps": [
    {
      "id": "approach_truck",
      "type": "go_to_waypoint",
      "params": { "anchor": "diner_parking", "radius": 12, "mode": "vehicle" },
      "labelKey": "missions.rent_collection.step.approach"
    },
    {
      "id": "ram_truck",
      "type": "damage_vehicle_to_threshold",
      "params": {
        "target": "fleeing_ice_cream_truck",
        "thresholdPct": 35,
        "attribution": "player_only",
        "escapeRadius": 220,
        "timeoutSec": 180
      },
      "labelKey": "missions.rent_collection.step.ram"
    },
    {
      "id": "collect_payment",
      "type": "deliver_item",
      "params": { "itemId": "rent_envelope", "to": "redban_dock" },
      "labelKey": "missions.rent_collection.step.collect"
    }
  ],
  "outcomes": {
    "success": { "money": 750, "items": [], "flags": ["rent_collected"], "unlocks": ["rent_collection_ii"] },
    "failure": { "money": 0, "penaltyMoney": 100, "respawn": "last_anchor" }
  },
  "retry": { "mode": "replay_from_start", "cost": 0, "cooldownSec": 10 },
  "meta": { "template": "chase_ram", "tags": ["vehicle", "combat"], "estMinutes": 5, "difficulty": 2 }
}
```

### 5.1 Field rules and invariants

| Field | Rule |
|---|---|
| `id` | Stable, snake_case, unique forever (used in save data and ledger keys). Never reused after removal. |
| `version` | Bumped when the definition shape changes; validator checks supported versions. |
| `index` / `chapter` | Authoring/progression metadata only; never used by engine logic. |
| `giver.npcId` | Must exist in `data/storyline-npcs.json` and have a non-empty `avatar`. |
| `giver.anchor` | Must exist in `data/mission-anchors.json`. |
| `unlock.requires` | Must form an acyclic graph; validator rejects cycles and missing IDs. |
| `briefing` / label keys | Must resolve in the text bundle; avatars resolve from NPC data by `speaker`. |
| `steps[].type` | Must be registered in the objective registry. |
| `steps[].id` | Unique inside the mission; referenced by gates, branches, and tests. |
| `steps[].params` | Must validate against that type's declared schema (defaults allowed). |
| `steps[].timeoutSec` | Positive when present; failure behavior declared per type. |
| `outcomes.*.flags` | Namespaced (`mission:<id>:<flag>`) to avoid collisions with crime/world flags. |
| `outcomes.success.money` | Non-negative integer; reward applied through idempotent ledger key. |
| `meta.template` | Must name a recipe in the companion document; used for coverage reporting. |

### 5.2 World anchor registry

`data/mission-anchors.json` maps semantic names to world positions and metadata, for example: `redban_dock`, `marina_pier`, `diner_parking`, `bank_alley`, `barber_shop`, `pawn_shop`, `jeweler_front`, `thrift_lot`, `salty_grill`, `auto_stand`, `beach_shack`, `boathouse`, `water_tower`, `trailer_park`, `downtown_plaza`, `highway_overpass`, `prison_gate`, `nightclub_entrance`, `radio_tower`, `stilt_house_row`. Each anchor record contains `{ x, z, heading?, radius?, buildingId?, doorRef?, notes }`. Missions reference anchors; level designers move anchors when the map changes, not mission files.

### 5.3 Text and avatars

All dialogue and labels are keys in `data/mission-text/<locale>.json`, with `{playerName}` style placeholders. Each line records `speaker` (`player`, or an NPC id). The UI resolves `assets/npcs/avatars/<avatar>` from `storyline-npcs.json`. This makes the dialogue handler reusable across all 30 missions and keeps localization/voice work out of engine code.

---

## 6. Mission lifecycle and state machines

### 6.1 Mission states

| State | Meaning | Legal exits |
|---|---|---|
| `locked` | Prerequisites not met. Hidden or shown greyed in log. | `available` (when unlock conditions pass) |
| `available` | Offered by the giver at their anchor. | `offered`, `locked` (if retracted by data) |
| `offered` | Briefing dialogue playing; player may accept or decline. | `active` (accept), `available` (decline) |
| `active` | Steps executing. | `succeeded`, `failed`, `abandoned` |
| `suspended` | Saved/rejoined state awaiting resume (server/disconnect). | `active`, `failed` (timeout policy) |
| `succeeded` | Terminal success; rewards granted once. | — (record retained for unlocks) |
| `failed` | Terminal failure; retry rules apply. | `available` (after cooldown), `active` (retry) |
| `abandoned` | Player/UI cancelled; no reward. | `available` |

### 6.2 Step states

`pending → running → completed | failed | skipped`. A step may also be `blocked` while a gate is unresolved. Steps advance strictly in order unless a `parallel_steps` or `branch` wrapper is present. On step completion the runner: (a) emits `step_completed`, (b) applies any step-level effects, (c) increments the index, (d) initializes the next step, (e) pushes its objective marker/dialogue to the HUD.

### 6.3 Dialogue states

`idle → playing → awaiting_choice → done`. The core handler owns a FIFO queue of lines; each line has `speakerId`, `textKey`, `avatar`, optional `choices`, and `advanceMode` (`input`, `auto`, `timer`). It emits `dialogue_started`, `dialogue_line_shown`, `dialogue_choice_selected`, `dialogue_finished`. Dialogue is skippable under configured rules (first playthrough of a mission: no skip; replay: skip allowed). Choices can set flags consumed by later gates, enabling branching without new objective types.

### 6.4 Runner public contract (preserving Task 08)

| Export | Contract |
|---|---|
| `MISSIONS` | Catalog of all mission definitions, keyed by id. |
| `createMissionRunner(options)` | Creates an initially idle runner with an event outbox and seeded RNG. |
| `startMission(runner, missionId)` | Validates unlock state and puts the runner into `offered`/`active`. |
| `stepMission(runner, context, dt)` | Advances the runner one fixed step. Returns `{ status, objective, dialogue, events }` where `objective = { x, z, label, progress?, type }` and `dialogue` is the current UI payload or `null`. |
| `spawnAirDropCrate(planeState)` | Returns a crate state with position, velocity inheriting the plane's horizontal `(vx, vz)`, vertical velocity/gravity, and lifetime. |

### 6.5 Per-tick order of operations

1. Re-evaluate mission-level gates (time-of-day, unlock flags) — may fail/suspend the mission.
2. Drain any pending dialogue lines (dialogue may block step progression).
3. Tick the currently running objective module with the host-provided world view and fixed `dt`.
4. Read the module result: `done`, `failed`, `progress` (0–1), `marker`, `events`, optional `counter` updates.
5. Apply step-level failure policy (timeout, target escaped, carrier destroyed, player busted/dead).
6. On `done`/`failed`, transition state, run teardown for that step, initialize the next step, and enqueue objective/dialogue updates.
7. On mission `succeeded`, write progress and enqueue the single idempotent reward transaction.
8. Return the four-part result object; hosts render it. No host API calls occur inside the runner.

### 6.6 Failure and retry policy

Each objective type declares its own failure triggers; mission data may add global ones. Standard failure causes: `timeout`, `target_escaped`, `target_destroyed` (vs. disabled), `cargo_lost`, `player_busted`, `player_dead`, `vehicle_destroyed`, `anchor_unreachable`, `gate_false`. A failed mission returns to `available` after `retry.cooldownSec`; retry replays from start by default, with optional from-checkpoint for long heists. Penalties are data-driven and applied through the same ledger. Cleanup is mandatory: every spawned entity, marker, listener, and crate is removed on fail/abandon/success via module `teardown`.

---

## 7. Objective type registry — the core reuse mechanism

### 7.1 Plugin contract

Each objective module declares:

| Field | Purpose |
|---|---|
| `type` | Unique string used in `steps[].type`. |
| `schema` | Parameter schema with defaults and ranges; used by the validator. |
| `init(stepContext, params)` | Creates step-local state; spawns needed entities; returns that state. |
| `tick(stepContext, state, worldView, dt)` | Returns `{ done, failed, progress, marker, events, reason? }`. |
| `teardown(stepContext, state)` | Removes entities/markers and cancels timers. |
| `dependencies` | Feature flags required (e.g. `vehicleDamage`, `plane`, `onFoot`, `weapons`, `crime`). |
| `editorMeta` | Display name, default params, hints, authoring category. |

`stepContext` provides services, not implementations: `dialogue.push()`, `flags.get/set`, `timers`, `rng`, `spawn/despawn` (with stable IDs), `economy` queries, and `emit()`. `worldView` is a read-only, host-provided snapshot: player state (on-foot/in-vehicle, vehicle model, speed, HP), entities by id/tag/radius, line-of-sight and distance helpers, item/inventory state, crime/wanted state, and world time. Because these are adapters, identical runner code works in the browser and on the server.

### 7.2 Objective type catalog

#### A. Navigation and interaction

| Type | Key params | Completion | Failure / notes |
|---|---|---|---|
| `go_to_waypoint` | `anchor`, `radius`, `mode` (`foot`/`vehicle`/`any`), `timeoutSec` | Player enters radius in required mode | Timeout. Emits marker `{x,z,label}`; supports chained waypoints. |
| `interact_npc` | `npcId` or `anchor`, `promptKey`, `dialogue` | Interaction input near NPC; optional line queue | NPC missing from world view. Reuses `interactPrompt`. |
| `knock_door` | `doorAnchor`, `knockCount`, `responseDelaySec`, `respondNpcId` | Player knocks required times and waits for response | Timeout; wrong door ignored. |
| `enter_vehicle` | `vehicleTag`/`model`, `requireOwned`, `anchor` | Player enters matching vehicle | Timeout; rejects wrong model. |
| `drive_to_zone` | `zone` (anchor + radius/polygon), `requiredModel`, `parkSpeedMax` | Vehicle inside zone below speed threshold | Timeout, wrong vehicle, vehicle destroyed. |
| `follow_vehicle` | `targetId`, `distanceMin/Max`, `durationSec` | Player stays in band for duration | Band broken too long, target lost/destroyed. |
| `wait` | `seconds` or `timeOfDay`, `anchor` | Timer or world-clock condition met | Optional timeout. Used for stakeouts. |

#### B. Chase, ram, and combat

| Type | Key params | Completion | Failure / notes |
|---|---|---|---|
| `chase_target` | `targetId`, `catchRadius`, `timeoutSec` | Player within catch radius of fleeing target | Timeout or target escaped zone. Feeds `fleeing_ai` states. |
| `damage_vehicle_to_threshold` | `targetId`, `thresholdPct`, `attribution`, `escapeRadius`, `timeoutSec` | Target HP ≤ threshold from attributed player impacts/weapons | Target destroyed (if mission wants capture), escaped, or timeout. Emits ram events + HP progress. |
| `disable_vehicle` | `targetId`, `stopSpeed`, `holdSec` | Target stationary below speed for hold duration | Timeout. Used for repo missions. |
| `escape_police` | `wantedStarsMin`, `clearCondition`, `timeoutSec` | Wanted state clears / loses pursuit | Timeout, busted, death. Requires crime system or debug injection. |
| `neutralize_target` | `targetId`, `mode` (`downed`/`arrested`) | Target in terminal state | Timeout; requires weapons/NPC states. |

#### C. Items and delivery

| Type | Key params | Completion | Failure / notes |
|---|---|---|---|
| `pickup_item` | `itemId`, `qty`, `anchor`, `spawnOnStart` | Item added to player inventory | Item destroyed/unreachable; timeout. Uses item tx. |
| `deliver_item` | `itemId`, `qty`, `to` (anchor/NPC/vehicle) | Inventory debited and destination credited | Timeout, wrong destination, carrier destroyed. |
| `collect_multiple` | `itemIds[]`, `qtyEach`, `anyOrder` | All collected | Timeout; supports per-item markers. |
| `load_vehicle` | `itemId`, `vehicleTag`, `capacity` | Cargo transferred to vehicle storage | Vehicle destroyed before load. |
| `unload_at` | `vehicleTag`, `itemId`, `zone` | Cargo delivered from vehicle to zone | Cargo lost with vehicle. |

#### D. Vehicle-specific mechanics

| Type | Key params | Completion | Failure / notes |
|---|---|---|---|
| `plane_takeoff` | `vehicleTag`, `runwayAnchor`, `minSpeed` | Airborne above speed from runway | Crash before takeoff. |
| `fly_through_checkpoints` | `checkpointAnchors[]`, `order`, `timeoutSec` | All checkpoints crossed in order | Timeout, crash. Uses simplified plane steering (heading + bounded yaw rate; no stall model). |
| `drop_payload` | `itemId`, `count`, `dropZone`, `minAltitude`, `speedRange` | Required crates land inside zone | Crate destroyed/outside zone, plane crash, timeout. Crates inherit plane velocity. |
| `boat_dock` | `boatTag`, `dockAnchor`, `dockSpeedMax` | Boat moored at dock | Timeout, boat destroyed. |
| `street_race` | `checkpointAnchors[]`, `timeLimitSec`, `opponentId?` | Player crosses finish before limit / opponent | Timeout, wrong order, vehicle destroyed. |
| `ram_chain` | `targets[]`, `thresholdPct` | All targets disabled in sequence | Any escape/destroy. Multi-target variant of ram. |

#### E. Story and control-flow wrappers

| Type | Key params | Completion | Failure / notes |
|---|---|---|---|
| `dialogue_choice` | `lineKey`, `choices[]`, `flagEffects` | Player selects a choice | Timeout if choice required. Sets flags for later gates. |
| `condition_gate` | `predicate`, `onFalse` | Predicate true | Predicate false → branch/fail per data. |
| `parallel_steps` | `children[]`, `mode` (`all`/`any`) | All/any child steps complete | Any child fails (for `all`). |
| `repeat_step` | `child`, `count`, `counterLabel` | Child completed N times | Timeout; useful for multi-drop runs. |
| `flag_set` | `flags[]` | Immediate side effect, auto-complete | — |

New types must be added to this table, the registry, the validator schema, the test matrix, and the companion recipe book in the same change. That is the only time engine work is expected.

### 7.3 Deep dive: chase and vehicle-health (ram) module

This is the most gameplay-sensitive reusable module, so its contract is explicit:

- **Fleeing target AI states:** `idle → alerted → fleeing → cornered → disabled → captured`. Transition on player proximity, damage, or scripted trigger. Target uses the same planar vehicle physics as the player through a shared adapter; it does not get special collision rules.
- **Damage attribution:** only impacts/weapons attributed to the active mission player reduce the mission "compliance" metric. Ambient traffic collisions and world damage must not count. Attribution data comes from the damage/explosion system (Task 02) or injected debug events while that system is pending.
- **Threshold:** `thresholdPct` is percent of target max HP; the module reports continuous `progress = (100 - hpPct) / (100 - thresholdPct)`. HUD shows a target-health bar.
- **Escape and failure:** if target leaves `escapeRadius` from the mission area or survives `timeoutSec`, fail with `target_escaped`/`timeout`. If HP reaches 0, data chooses `capture_on_zero` (success) or `destroyed_failure` (fail). Rent collection uses capture-on-threshold then payment delivery.
- **Events:** `target_spawned`, `target_alerted`, `target_hit {damage, source}`, `threshold_reached`, `target_escaped`.
- **Feature flag:** `vehicleDamage`. Without it, the module runs in `debug_injection` mode for tests only and cannot be used by player-facing missions until Task 02 lands.

### 7.4 Deep dive: pickup and delivery modules

- Pickups are world entities with stable IDs (`mission:<id>:item:<n>`), `itemId`, `qty`, and anchor. `pickup_item` adds to inventory via the same item transaction path the economy uses.
- `deliver_item` validates destination identity and quantity, debits inventory, credits destination, and emits `item_delivered`. Item conservation is a tested invariant: total quantity across world/inventory/destination stays constant.
- Vehicle cargo (`load_vehicle`/`unload_at`) stores items on the vehicle entity; destruction of a loaded vehicle destroys cargo and fails the step.
- Delivery destinations can be an NPC, a vehicle, a door, or a zone; all are anchors/IDs, never coordinates in mission data.

### 7.5 Deep dive: plane steering and momentum drops

Per the reference video, this mechanic is intentionally simplified:

- **Steering:** the plane uses planar physics with heading and a bounded yaw rate, no stall/angle-of-attack simulation. Throttle changes speed; turns are responsive enough for waypoint flying. It shares the vehicle adapter, so server and client agree on motion.
- **Crate spawn:** `spawnAirDropCrate(planeState)` returns a crate with horizontal velocity equal to the plane's `(vx, vz)` at release, an initial vertical velocity, gravity applied to `y`, and a lifetime. This is the defining behavior to preserve in tests: a crate released from a fast plane lands far ahead of the release point.
- **Drop step:** validates minimum altitude and speed range, spawns N crates with spaced release timing, checks landing position against the drop zone, and reports how many landed inside. Success requires the configured count; near-misses can be a partial-credit data option.
- **Failure:** plane crash, crate destroyed, too few crates in zone, timeout. Cleanup removes all crates and their markers.
- **Feature flag:** `plane` (Task 03).

### 7.6 Deep dive: dialogue core handler

- One handler serves every mission: it owns the line queue, typewriter timing, speaker avatar from NPC data, choice list, skip rules, and `dialogue_finished` event.
- It is driven entirely by the runner's returned `dialogue` payload; `MissionHUD` is a dumb renderer of that payload.
- Advance input (E/Enter/Space), skip (Esc/hold), and choice selection are `C2S.mission_action` events online; the server advances the queue, not the client.
- Text keys and avatar references are data; no dialogue strings live in engine or UI modules.

---

## 8. Browser presentation plan

### 8.1 `game3d/mission-ui.js` (`MissionHUD`)

Public contract from Task 08: `update({ status, objective, dialogue })` and `destroy()`. Suggested extensions (additive, optional): `showLog(missions)`, `showNotification(event)`, `showChoices(choices)`, `setProgress(progress)`. It must not import Three.js or touch `main.js`; it is constructed by the browser adapter and updates its own DOM nodes inside the existing `game.html` HUD shell.

Elements:

| Element | Content |
|---|---|
| Objective banner | Step label key resolved to text, `step i / n`, progress bar from objective `progress`. |
| Dialogue box | Speaker name, avatar from NPC data, typewriter text, "press E" hint, choice list. |
| Marker UI | Distance/arrow to objective marker; minimap marker drawn by `mission-world.js`. |
| Interact prompt | Reuse existing `interactPrompt` for NPC/door/vehicle interactions. |
| Mission log | Available/active/completed lists with chapter grouping and giver names. |
| Notifications | Success/failure/reward/flag messages with `aria-live`. |

Accessibility: `aria-live="polite"` for dialogue and objective changes; keyboard-only completion of all dialogues/choices; icons plus text (not color alone); readable at the game's low internal resolution; no essential information conveyed only by a world marker.

### 8.2 `game3d/mission-world.js`

Owns Three.js presentation: waypoint beacons, target highlights, drop-zone rings, spawned mission entity meshes, and crate visuals. It reads runner events/state via the adapter and never decides gameplay. This is the only mission file allowed to import Three.js.

---

## 9. Online/offline integration

### 9.1 Solo mode

The browser adapter assembles a `worldView` from local state (player, traffic, parked cars, items, world time, and crime state when available), calls `stepMission(runner, worldView, fixedDt)` in the main loop, and renders the returned payload. Mission entities spawned by objective modules get local presentation through `mission-world.js`.

### 9.2 Online mode

**Protocol additions (versioned, sanitized, rate-limited):**

| Direction | Message | Payload (proposed) |
|---|---|---|
| C2S | `mission_action` | `{ seq, missionId, stepId?, action, payload? }` where `action ∈ { accept, decline, interact, choose, knock, drop, abandon, retry }`. |
| S2C | `mission_state` | Compact authoritative state: `{ missionId, status, stepIndex, stepStatus, objective, progress, dialogueCursor }`. |
| S2C | `mission_event` | Reliable one-time events: `briefing`, `choice_result`, `step_completed`, `succeeded`, `failed`, `reward`. |
| S2C | snapshot extension | Optional per-player `activeMissionId`, `objectiveMarker`, and nearby `missionEntities` (with stable IDs). |

Clients never send success/failure claims, reward requests, or position authority for mission entities. `sanitizeMissionAction` bounds strings, validates enums, checks `seq`, and rate-limits per player.

**Server ownership:** `GameRoom.step()` calls the mission runtime after vehicle stepping with an adapter built from players, entity registries, colliders, world time, and (when available) crime/wanted state. Mission runtime updates runners, resolves actions, emits events, and returns side effects. Progress is persisted asynchronously at step boundaries; rewards are applied once with `applyEconomyTx({ idempotencyKey: 'mission:'+id+':'+playerId, ... })`.

**Authority table:**

| Mechanic | Offline owner | Online owner |
|---|---|---|
| Player/vehicle transforms | Local sim | Server room |
| Fleeing target AI | Local runner adapter | Server mission runtime |
| Damage attribution | Local damage hook | Server damage hook |
| Item pickup/delivery | Local runner | Server (inventory is server-owned) |
| Plane + crates | Local sim | Server sim; client renders crate visuals |
| Dialogue progression | Local runner | Server (client sends choices only) |
| Timers/unlocks/flags | Local runner | Server |
| Rewards | Local store adapter | Server ledger |

**Multiplayer rules:** missions are **personal** (one active mission per player) while mission entities live in the shared world and are visible to nearby players. Only the owning player's actions affect their runner; a target cannot be claimed by two players. Giver NPCs are world objects but interaction is per-player. Rewards and flags are per-player. Griefing policy: another player may not complete, steal, or destroy the owner's mission item/target for credit; damage from others is treated as ambient (non-attributed). On disconnect, persist `active/suspended` and resume on rejoin with a policy timeout.

---

## 10. Economy, progression, and persistence

- **Rewards:** money, items, flags, faction reputation, and unlocks are all data. Money/items go through `applyEconomyTx` with idempotency keys; flags/unlocks go through `saveMissionProgress`. Same reward key format offline and online.
- **Unlock graph:** chapter → prerequisite missions → optional flags/money/time-of-day. Validator rejects cycles and unreachable missions. Chapter gates keep the 30-mission curve sensible.
- **Progress record:** `{ missionId, status, stepIndex, stepStatus, counters, flags, entitySummary, startedAt, updatedAt }`. Stored in existing `mission_progress` table/`store` methods.
- **Checkpoint cadence:** save on mission start, each step transition, success, failure, and player checkpoint/disconnect. Never per tick.
- **Fail/retry:** penalty money and cooldown come from data; retry replays from start (or checked checkpoint for long heists). Cleanup is guaranteed before retry.
- **Item IDs catalog:** `data/mission-items.json` (or a section of the mission schema) lists item IDs used by missions so delivery/pickup types can be validated statically.

---

## 11. Testing and QA plan

| Layer | Coverage |
|---|---|
| Runner unit tests | All state transitions, legal/illegal transitions, dialogue queue, event ordering, idempotent reward emission, RNG determinism. |
| Objective module tests | Per type: success, each failure cause, progress monotonicity, teardown leaves no entities, schema validation of params. |
| Ram module tests | Attribution (player vs ambient), threshold crossing, target destroyed vs disabled, escape radius, timeout. |
| Delivery tests | Item conservation, wrong destination rejection, vehicle-destroyed cargo loss. |
| Plane drop tests | Crate horizontal velocity equals plane velocity at release, gravity on y, landing inside/outside zone, multi-crate count, cleanup. |
| Golden journeys | One data-driven test per mission (30) using a scripted `worldView` trace and fixed seed; asserts final status, reward key, and key events. |
| Schema/graph validation | All definitions valid, NPC/anchor/type refs exist, unlock graph acyclic, every mission has giver/steps/outcomes, every text key resolves. |
| Determinism parity | Identical seed + input trace in browser adapter and Bun server produce identical runner outputs. |
| Room integration | Client action → server validation → mission state → saved progress → ledger row; no duplicate reward on replayed action. |
| Manual QA checklist | Accept/decline, marker visible, dialogue/choice, step transitions, fail + retry, reward once, save/reload, second player present, cleanup verified. |

Validation command (spec): `bun run validate:missions` — static checks plus coverage report showing objective-type usage and recipe coverage. Tests: `bun test server/test/missions.test.js` and per-system files, matching repository conventions.

---

## 12. Implementation sequence (phases, with exit conditions)

**Phase 0 — Contracts and tooling (design freeze).**
Freeze the schemas, anchor registry format, event names, protocol messages, and the Task 08 public façade. Specify the validator and coverage report. *Exit:* documents reviewed; no gameplay code written yet.

**Phase 1 — Core runner + dialogue + first three missions.**
Implement pure runner, registry skeleton, dialogue handler, and the three brief missions: `brian_intro` (contact intro + waypoint), `rent_collection` (chase/ram + payment), `seaplane_airdrop` (cargo → plane → momentum crate drop). Keep Task 08 file surface. *Exit:* `server/test/missions.test.js` passes full progression of all three, including momentum inheritance assertions.

**Phase 2 — Objective module library + HUD/world presentation.**
Implement the navigation/interaction, chase/ram, pickup/delivery, and plane objective modules behind the registry; build `MissionHUD` and `mission-world.js`. Feature-flag modules whose dependencies (damage, plane, on-foot, weapons) are not landed. *Exit:* every catalog type in sections 7.2–7.6 has tests and documentation; HUD renders runner payload without `main.js` edits.

**Phase 3 — Authoring pipeline + first 10 missions.**
Add data files, validator, recipe book, debug mission console, and golden-test generator. Prove the "data-only mission" claim with 10 missions using existing types only. *Exit:* adding mission #11 requires zero engine edits; validator + goldens pass.

**Phase 4 — Online authority and persistence.**
Add protocol messages, server mission runtime, `GameRoom` integration, progress persistence, and idempotent rewards. *Exit:* solo/online determinism parity test and room integration test pass; no duplicate rewards on replay.

**Phase 5 — Remaining 20 missions, chapters, and polish.**
Author the full 30 from `docs/mission-content-plan.md`, including branches, gates, escalating parameters, and finale. *Exit:* all 30 pass goldens and manual QA; coverage report shows ≥90% type reuse.

**Phase 6 — Hardening.**
Abandon/retry/suspend edge cases, disconnect/rejoin, multiplayer griefing rules, accessibility pass, localization keys complete, performance check of mission entity cleanup. *Exit:* full QA checklist green for all missions.

Dependencies: Phase 2's ram/plane/weapons/escape modules rely on Tasks 02/03/06/07; keep them flagged and testable via debug injection so mission work is not blocked, but do not ship player-facing missions that depend on missing systems.

---

## 13. Risks and decisions needed before coding

1. **Canonical identity:** Vice Key vs Turbo Vice; "Brian" vs Redban. Fix names before writing 30 text bundles.
2. **Damage dependency:** ram threshold needs Task 02. Decide whether `rent_collection` ships only after damage lands or uses a minimal mission-local damage hook (recommended: shared damage hook).
3. **Plane availability and feel:** Task 03 must provide a plane model before `seaplane_airdrop` is player-facing. Simplified steering is planned, but the yaw-rate/speed tuning needs a playtest gate.
4. **On-foot interactions:** `interact_npc`/`knock_door` depend on in-progress on-foot work. Fallback: vehicle-proximity interaction radius with the same contract until on-foot is stable.
5. **Crime/wanted integration:** `escape_police` and chase missions with police require Task 06. Until then, use timer/zone-based `lose_pursuit` data or debug injection; do not fabricate police presence.
6. **Multiplayer scope:** recommend personal missions with shared, read-only world entities for the first release. Shared/competitive missions need a separate authority model and are out of scope here.
7. **Time gating:** world time runs ~20 minutes per day and the HUD has a debug time selector; decide whether time-gated missions use real progression, a debug override, or both.
8. **Protocol compatibility:** adding snapshot fields/messages requires a `PROTOCOL_VERSION` decision and backward-compatible handling for older clients.
9. **Save migration:** mission progress schema may evolve; include a version field in the saved progress JSON and a migration rule.
10. **Text volume:** 30 missions × briefing/steps/outcome lines is a large localization surface; enforce key naming and placeholder rules early.

### 13.1 Open questions for the user

- Should missions be **personal-only** initially, or should any mission support two players cooperating? (Plan assumes personal-only.)
- Should failed missions cost money, or only time? (Plan defaults to a small data-driven penalty; set to 0 if preferred.)
- Are the three brief missions mandatory entry points for all 30, or should some be available from the start?
- Should dialogue be skippable on first play? (Plan says no for first play, yes on replay.)
- Which canonical game/NPC names should be final: Vice Key or Turbo Vice; Redban or a literal "Brian"-style contact?

---

## 14. Acceptance criteria for "30 missions are easy to create"

The framework is successful when all of the following are true:

- 30 mission definitions exist in data, and **at least 27 of them required no engine changes** after Phase 2 (the remaining ones are allowed to introduce documented new objective types).
- `bun run validate:missions` passes with no missing NPC/anchor/type/text references and an acyclic unlock graph.
- One golden-journey test per mission passes, plus determinism parity between browser and server runners.
- A new mission can be authored from a recipe in **under ~15 minutes** once anchors and text conventions exist, following the checklist in the companion document.
- Objective-type coverage report shows heavy reuse: no type used by only one mission unless it is a deliberate finale mechanic.
- Manual QA checklist passes for every mission in solo mode and with a second player in the room.
- Rewards are granted exactly once per mission/player, including on replayed network messages and after disconnect/rejoin.

---

## 15. Relationship to existing task documents

- `tasks-todo/external/08-missions-engine.md` is the **first slice** of this plan (runner façade, three mission IDs, HUD, tests). This document expands it without breaking its exported contract.
- `tasks-todo/external/04-modular-npcs.md`, `02-vehicle-damage-explosions.md`, `03-vehicle-catalog-and-suspension.md`, `06-crime-wanted-system.md`, and `07-weapons-and-hud.md` are feature dependencies referenced by objective-type flags.
- `docs/police-crime-implementation-plan.md` is the model for this document's structure: design-only, explicit system boundaries, phases with exit conditions, and server-authority rules.
- `docs/architecture.md` defines the original data/simulation/render separation that this plan preserves (pure simulation, no Three.js in rules).

See `docs/mission-content-plan.md` for the recipe book, the 30-mission index, and the step-by-step authoring/QA workflow.
