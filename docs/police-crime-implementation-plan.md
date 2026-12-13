# Police and Crime Systems: Implementation Plan

> Historical design brief. The shipped [five-star rules and verification guide](police-gameplay.md) supersede the six-star and witness proposals below.

## Purpose

This document plans the complete police and crime gameplay loop for the current 3D island driving game. It is a design and implementation sequence only; it does not implement the systems.

The intended loop is: a player commits a detectable crime, witnesses or evidence report it, a wanted level rises, police units search and respond, the player escapes or is caught, and the outcome clears or applies consequences. The same rules must work in solo play and in an online room.

## Current project state and constraints

- `game3d/main.js` runs the browser game loop, local ambient traffic, minimap, rendering, and multiplayer client. The worktree currently contains uncommitted on-foot movement and vehicle entry/exit work (`game3d/player.js`, `shared/player-physics.js`, and related HUD wiring); this plan treats that work as an in-progress dependency and does not assume it is already integrated or complete.
- `game3d/world.js` creates parked car meshes and collision rectangles. Parked car records currently have a model id and transform, but no stable unique identity or owner metadata.
- `shared/traffic-ai.js` provides deterministic-friendly, Three.js-free road traffic simulation. It is currently used by the client, not by `GameRoom`.
- `server/world/room.js` authoritatively simulates connected player vehicles and snapshots player state. It does not simulate pedestrians, ambient traffic, parked cars, police, crime, or wanted state.
- `shared/protocol.js` defines the WebSocket message types. The current client/server protocol has no crime, police, or wanted-state messages.
- `game.html` contains the HUD shell and `game3d/main.js` owns its current DOM wiring. The worktree currently includes an enter-vehicle prompt and on-foot controls. The older `index.html` is a separate legacy entry point and is not the target for this plan.
- `tasks-todo/external/06-crime-wanted-system.md` describes an initial wanted-level slice. Its narrow file list and client-only shape are insufficient for a complete online system; this plan expands the scope.

## Design principles

1. **One rules implementation.** Put simulation and crime evaluation in pure shared JavaScript modules without Three.js or DOM dependencies. Use the same rules offline and on the server.
2. **Server authority online.** The server decides which crimes occurred, who witnessed them, wanted level, police commands, arrest, death, and escape results. Clients send input and render snapshots; clients do not grant wanted state or report successful arrests to themselves.
3. **Local authority offline.** In solo mode, the browser owns the simulation and feeds it the same inputs and world events the server would use.
4. **Stable entity identities.** Parked cars, traffic, pedestrians, witnesses, and police need IDs that do not depend on a visual model name or array index.
5. **Bounded simulation cost.** Simulate police at a slower fixed cadence than rendering, cap active units, use the road graph and spatial queries, and avoid per-frame world-wide witness scans.
6. **Explicit game rules.** Put point thresholds, witness ranges, line-of-sight rules, cooldowns, arrest conditions, escalation, and reset consequences in documented tunable configuration.

## Gameplay contract to settle before implementation

The existing brief proposes six wanted stars and these events: stealing an NPC-owned vehicle, witnessed assault against civilians, assaulting police, and vehicle explosions. Before implementation, confirm or define the following in the tuning/config contract so that behavior does not drift between modules:

- Crime point values and thresholds for each of the six stars, including whether points accumulate within an active pursuit and how they decay.
- Whether vehicle theft is always reported, only reported when witnessed, or discovered later through a vehicle lookup/plate check. Recommended initial behavior: theft creates a report only when a witness can identify the player; otherwise the stolen vehicle is marked and can be discovered by nearby patrols.
- What counts as a witness: range, field of view, occlusion, awareness, and reporting delay. Reuse a common visibility helper for witnesses and police.
- Which on-foot actions are in the first complete playable release. On-foot movement and vehicle entry/exit are present as uncommitted worktree changes, but punching, firearms, and pedestrian reactions are not established by the current design; assault/shooting triggers require those gameplay features or test/debug event injection first.
- Whether arrest/death respawns the player, resets the car, removes money, or applies another penalty. The outcome must be consistent offline and online.
- The escalation policy at each star, including when shooting begins, whether roadblocks are included, and what "heavy response" means using the available vehicle roster.

Until those choices are made, keep values in a single config object and mark provisional tuning clearly.

## Target system boundaries

### Shared simulation and rules

- **Crime catalog and wanted state:** point values, thresholds, timers, decay/blink state, pursuit memory, busted state, and reset behavior.
- **Crime event evaluation:** validates event type and context (victim type, ownership, witness evidence, duplicate prevention) and emits a normalized crime report.
- **Witness simulation:** selects nearby eligible witnesses, evaluates awareness/visibility, applies report delay, and produces evidence with source and timestamp.
- **Police AI:** unit state machine, target selection, pursuit/search behavior, arrest attempt, combat/roadblock commands, and despawn/reset behavior.
- **Road integration:** police navigation on `buildRoadLaneGraph()` paths, route recovery, traffic interaction, and safe stopping/passing rules.
- **World entity data:** stable police, pedestrian, traffic, and parked vehicle IDs plus ownership, status, and authoritative transforms.

### Browser presentation

- Police vehicle/person rendering and animation, using existing vehicle and NPC builders where they fit.
- Wanted stars and pursuit cues in the HUD, with accessible text/state and a clear blinking/escape indication.
- Minimap markers for visible/known police and a restrained search-area indicator if the design calls for one.
- Audio/visual feedback for crime confirmation, escalation, police search, arrest attempt, busted outcome, and escape.

### Online protocol and room ownership

- Server-owned simulation entities and state included in nearby snapshots or dedicated event messages.
- Client crime intents only for actions the server cannot infer directly; server validates them against current entity state and proximity.
- Reliable one-time outcome events for busted/respawn and crime feedback; ordinary transforms may remain in snapshots.
- Versioned, bounded, sanitized message shapes and rate limits for any new client message.

## Implementation sequence

### Phase 0 — Rules and entity contracts

1. Finalize the gameplay choices above and add a single written tuning table: crime event, points/evidence requirements, star thresholds, cooldowns, clear delay, arrest rules, escalation, and consequences.
2. Define IDs and data shapes for parked vehicles, pedestrians/witnesses, traffic vehicles, police units, crime events, evidence reports, wanted state, and outcomes. Keep render objects out of these contracts.
3. Define the simulation ownership rule for online and offline modes and specify which state is replicated to the player versus kept server-side.
4. Define versioning and compatibility expectations for snapshots and new WebSocket messages.

**Exit condition:** every rule that can change gameplay has one named owner/config field, and every gameplay entity can be identified independently of its mesh.

### Phase 1 — Crime and wanted-state core

1. Add a pure shared crime/wanted module. Its responsibilities should include state creation, normalized crime reporting, point-to-star mapping, timer advancement, blinking/clear behavior, and terminal outcomes.
2. Use explicit state transitions such as `calm`, `reported`, `pursuit`, `searching`, `blinking`, `busted`, and `escaped`; avoid unrelated booleans that can form invalid combinations.
3. Implement event deduplication/cooldowns so one collision, held input, or repeated network message cannot award points every tick.
4. Implement the six-star relentless rule as a clear invariant: ordinary evasion timers cannot clear the maximum level; only the defined terminal outcomes can end it.
5. Return commands/events from pure stepping functions instead of creating meshes or touching browser/server APIs.

**Exit condition:** the same fixed input sequence produces the same wanted-state transitions and outputs in browser and Bun runtime.

### Phase 2 — Vehicle and crime-world data

1. Extend parked-car records from `game3d/world.js` with stable IDs, owner/category, theft state, and model data. Keep the visual group as a separate presentation reference.
2. Establish one world entity registry or equivalent lookup layer for parked, traffic, civilian, and police entities. Define lifecycle operations for spawn, update, removal, and reuse.
3. Add attribution rules for entering/driving away in an owned parked vehicle. Prevent false theft reports when the car is unowned, already stolen, or entered by its owner if that concept exists.
4. Add minimal pedestrian/witness entities and an awareness/visibility model. Integrate with the in-progress on-foot movement and vehicle entry/exit work. If on-foot combat is deferred, keep assault event input behind a validated event contract and do not imply that the player can perform it in normal gameplay.
5. Add vehicle damage/explosion event hooks only when vehicle damage exists; until then, treat explosions as a planned event source, not a fabricated trigger.

**Exit condition:** a vehicle can transition once from parked/owned to stolen, and crime evaluation receives enough context to distinguish legitimate use from theft.

### Phase 3 — Witnesses, reports, and evidence

1. Add spatial lookup for candidate witnesses using the project’s spatial grid or a dedicated bounded neighborhood query.
2. Evaluate distance, facing/field of view, obstruction, witness type, and awareness according to the Phase 0 rules.
3. Add delayed reporting and evidence quality/source fields. Let a witness fail to report if incapacitated or prevented from observing, if those mechanics exist.
4. Add discovery-based vehicle reporting so an unwitnessed theft can still become known to police when an officer finds it, if selected in the rules.
5. Ensure nearby unrelated crimes do not leak to players who could not see/hear them in multiplayer.

**Exit condition:** witnessed/unwitnessed versions of each supported crime have documented and repeatable report outcomes, including online validation.

### Phase 4 — Police response and pursuit AI

1. Implement a pure police state machine with explicit states: patrol, investigate, search, pursue, intercept, arrest, engage, return, and removed. Use only states needed by the selected design.
2. Build a dispatch layer that chooses spawn points outside the player’s immediate view, honors a maximum active-unit budget, and escalates unit composition by wanted level.
3. Route units on the existing road lane graph. Add pursuit steering/speed control, target refresh, blocked-route recovery, and handling for the player leaving the road graph or entering water/bridges.
4. At low wanted level, pursue and attempt arrest only under the configured speed/proximity conditions. At higher levels, issue escalating pursuit, interception, and combat commands.
5. Implement police visibility tracking and last-known player position. When sight is lost, switch from direct pursuit to search; start wanted cooldown only when no active police has qualifying sight/range.
6. Define officer/player collision and weapon interactions, surrender/stun/arrest rules, and team/other-player behavior for multiplayer.
7. Add traffic-aware driving and cleanup so police cannot accumulate indefinitely or remain stuck after a pursuit ends.

**Exit condition:** a police unit can be dispatched, find and pursue the player, lose sight and search, arrest under valid conditions, and cleanly return or despawn.

### Phase 5 — Authoritative server integration

1. Extend `GameRoom` to own the crime state and authoritative simulation for relevant world entities. The current server only simulates player vehicles, so this is a first-class server expansion, not just a snapshot field.
2. Decide whether all ambient traffic and witnesses move on the server or whether a smaller authoritative police/crime subset is used. Do not let the client’s current `stepTraffic()` copy independently determine police outcomes.
3. Add validated event handling for player actions that are not inferable from movement. Validate player identity, target existence, distance, cooldown, and legal target type.
4. Add bounded server outputs for wanted state, police units, and terminal events. Use snapshots for state that needs reconciliation and discrete events for one-time feedback/outcomes.
5. Reconcile client prediction carefully: the client can predict driving and render interpolated police, but must accept the server’s wanted level, arrests, and state transitions.
6. Define disconnect behavior during pursuit, room shutdown/restart behavior, and whether pursuit state persists or is discarded.

**Exit condition:** a modified client cannot grant itself stars, clear pursuit, arrest an officer, or suppress a server-confirmed crime.

### Phase 6 — Offline mode and client integration

1. Add a local simulation owner that uses the same shared modules and world data when `NetClient` is offline.
2. Wire crime events from driving/vehicle interactions and future combat inputs into the local rules layer.
3. Add police meshes through `TrafficRenderer`-style synchronization or a dedicated police renderer. Render from simulation data and never store authoritative logic on Three.js objects.
4. Add wanted HUD in `game.html` and `game3d/main.js`: six-star display, blink state, search/pursuit status, and terminal busted/escaped feedback.
5. Add minimap police markers using visibility/knowledge rules; do not reveal hidden police just because the client has their full simulation data in solo mode.
6. Add sound and accessibility feedback in a way that can be disabled or reduced without changing simulation rules.

**Exit condition:** the entire loop can be played offline, including report, escalation, evasion, arrest/escape, and reset.

### Phase 7 — Tuning and hardening

1. Tune spawn distances, pursuit speeds, unit caps, report delays, cooldowns, and escalation against the island’s actual road layout.
2. Check simulation cost at the intended room size and ensure server tick time remains bounded with maximum police and witness populations.
3. Add observability counters: active police by state, crime reports by type, arrest/escape counts, stuck-unit recoveries, and average step cost.
4. Verify malformed or repeated network events are rejected and do not create unbounded entities or point awards.
5. Review edge cases: reconnects, simultaneous crimes, multiple witnesses, multiple players in one pursuit, player disconnect, world boundary/water, unreachable targets, and arrest near another player.

## Rules and state-transition reference

The final rules table should at minimum answer these transitions:

| Situation | Required rule |
|---|---|
| Valid crime becomes known | Award configured points once, identify responsible player, update wanted tier, create/refresh police response. |
| Crime has no witness | Apply the selected no-report or delayed-discovery behavior; do not silently treat every crime as witnessed. |
| Police can see player | Pursuit stays active; update target and escalation based on wanted level. |
| Police loses sight | Search last known position; do not begin escape timer while another qualifying unit still sees the player. |
| Player remains unseen for cooldown | Enter blinking/escape window, then clear below maximum wanted tier after the configured delay. |
| Maximum wanted tier | Keep response relentless until arrest/death or another explicitly defined terminal event. |
| Arrest conditions satisfied | Emit one authoritative busted outcome, stop pursuit, apply configured penalty/respawn, and clear or reset state. |
| Player escapes | Emit one authoritative escape outcome, clear wanted state according to configured rules, and resolve/clean up police units. |

## Verification plan for the implementation phase

These checks are proposed for later implementation work; none are run by this documentation task.

- **Pure rules:** point thresholds, crime gating, duplicate suppression, timer boundaries, blinking, maximum-tier persistence, arrest, escape, and reset.
- **Witnesses:** range and facing edges, occlusion, delayed report, multiple witnesses producing one incident, and no-witness behavior.
- **Vehicles:** owned versus unowned, valid theft transition, repeated entry/exit, disconnected owner, and discovery-based reporting if configured.
- **Police AI:** spawn cap, escalation mapping, pursuit, sight loss/search, reacquisition, arrest attempt conditions, stuck recovery, and despawn.
- **Protocol/server:** malicious client cannot self-report success, duplicate events are idempotent, snapshots are bounded, and reconnect/disconnect behavior is defined.
- **End-to-end:** online and offline versions of the same scenario reach the same gameplay outcome; visual rendering may interpolate, but logical state agrees.

## Suggested implementation deliverables

The eventual implementation likely spans shared simulation modules, world/entity data, server room and protocol, client presentation/HUD, and focused tests. Keep this plan as the source of sequencing and acceptance criteria; split code changes into reviewable slices that follow the phases above rather than treating the original three-file task brief as the complete system.
