# Mission Content Plan — Recipe Book, 30 Missions, and Authoring Workflow

**Status:** Documentation only. No implementation is included.
**Read first:** `docs/mission-system-plan.md` defines the engine, schemas, objective-type registry, and integration rules. This document is the content companion: the reusable recipes, the concrete 30-mission index, and the workflow that makes adding missions cheap.

> Recipe names (`R1`…`R13`) and anchor names below are authoring conventions. All JSON/data shown is illustrative content, not implementation code.

---

## 1. How to use this document

1. Pick a recipe whose step shape matches the gameplay you want.
2. Copy the mission definition skeleton from the main plan (section 5).
3. Fill in giver, anchors, text keys, step params, rewards, and unlocks from the index below.
4. Run `bun run validate:missions`, then generate/run that mission's golden journey.
5. Playtest with the manual QA checklist in section 8.

The rule to protect: **authors edit data; engineers edit modules.** If a mission needs a step shape that no recipe covers, use the "new objective type" checklist in section 7 rather than a one-off special case in the engine.

---

## 2. Golden authoring rules

- **3–6 steps per mission.** Short missions (intros/fetch) use 2–3; heists use 6+ only when the extra stages teach something.
- **One new idea per mission.** Reuse everything else. Difficulty rises through parameters (distance, time limit, target HP, traffic density), not new mechanics.
- **Anchors, never coordinates.** Every waypoint, spawn, door, drop zone, and destination is a name from `data/mission-anchors.json`.
- **Givers are real NPCs.** `giver.npcId` must exist in `data/storyline-npcs.json`. Their `avatar`, `catchphrase`, and `questHook` are the writing palette.
- **Text is a key.** Briefings, step labels, dialogue lines, and outcomes live in `data/mission-text/<locale>.json`. Never put a sentence in a mission data file or engine file.
- **Every mission has a failure path and a retry path.** Even simple fetch missions can time out.
- **Every mission names a recipe** in `meta.template` so the coverage report can prove reuse.
- **Stable IDs are forever.** Mission IDs are used in save files and reward ledger keys; never rename or reuse them after release.
- **Feature flags are visible.** Missions requiring `vehicleDamage`, `plane`, `onFoot`, `weapons`, `crime`, or `boat` are marked so they can be gated until their dependency lands.

---

## 3. Recipe book

Each recipe lists its step skeleton, its parameter knobs, and the difficulty levers that keep it reusable across many missions.

### R1 — Contact & Waypoint (Meet & Go)
- **Shape:** `interact_npc(giver)` → optional `dialogue_choice` → `go_to_waypoint` → `interact_npc(report)`.
- **Knobs:** anchor pair, dialogue length, waypoint radius/mode, reward.
- **Levers:** distance, on-foot vs vehicle, whether a choice sets a flag.
- **Used by:** `brian_intro`, and as the opening beat of several other missions.

### R2 — Fetch & Return
- **Shape:** `go_to_waypoint(source)` → `pickup_item` → `go_to_waypoint(return)` → `deliver_item(giver)`.
- **Knobs:** item id, source/return anchors, qty, timeout.
- **Levers:** traffic-heavy route, time limit, item spawns only at night.
- **Used by:** `redban_boat_fetch`, `bobby_promo_run`, and as a segment inside larger missions.

### R3 — Chase & Ram
- **Shape:** `chase_target` → `damage_vehicle_to_threshold` (or `disable_vehicle`) → `pickup_item(payment/evidence)` → `deliver_item(giver)`.
- **Knobs:** target id/model, threshold %, attribution, escape radius, timeout, capture-on-zero vs fail-on-zero.
- **Levers:** target speed, number of targets (`ram_chain`), traffic density, wanted stars.
- **Used by:** `rent_collection`, `rent_collection_ii`, `frank_repo`, `nico_debt`, `carlos_neighborhood`.

### R4 — Escort / Follow
- **Shape:** `interact_npc` → `follow_vehicle(distance band, duration)` → `drive_to_zone` → optional `flag_set`.
- **Knobs:** lead vehicle, distance band, duration, destination zone.
- **Levers:** band tightness, lead vehicle speed, route complexity, police presence.
- **Used by:** `roxie_getaway`, `raul_recruit`, `claudio_getaway`, plus escort beats in parole/turf missions.

### R5 — Delivery Chain
- **Shape:** `pickup_item(A)` → `deliver_item(A)` → `pickup_item(B)` → `deliver_item(B)` (2–4 links).
- **Knobs:** item ids, anchors, per-link timeout, cargo damage rule.
- **Levers:** number of links, total time, route crossing town, fail-if-vehicle-damaged.
- **Used by:** `ken_paperwork_run`, `ramon_bowling` (door variant), `ken_bribe_drop`, `big_vape_food_run`.

### R6 — Multi-Pickup Collection
- **Shape:** `collect_multiple(itemIds[], anyOrder?)` → `go_to_waypoint(return)` → `deliver_item`.
- **Knobs:** item ids, count, anchors, ordered vs any order.
- **Levers:** spread of anchors, per-item markers, time limit.
- **Used by:** `bia_livestream`, `carl_gator_evidence`, `travis_chaos`.

### R7 — Street Race / Checkpoint Run
- **Shape:** `enter_vehicle` → `street_race(checkpoints, timeLimit, opponent?)` → optional `dialogue_choice`.
- **Knobs:** checkpoint anchors, order, time limit, opponent id, vehicle requirement.
- **Levers:** tighter time, more turns, rival racer, traffic.
- **Used by:** `dre_viral_stunt`, `lamarr_race`.

### R8 — Stakeout & Tail
- **Shape:** `go_to_waypoint(observation)` → `wait(seconds or timeOfDay)` → `follow_vehicle` → `interact_npc(report)`.
- **Knobs:** observation anchor, wait duration/time window, tail target, report NPC.
- **Levers:** night gating, tail distance, need to avoid detection (future flag).
- **Used by:** `carl_signal_hunt`, `carl_gator_evidence`, `stephanie_parole`, turf beats in `tony_turf`.

### R9 — Plane Cargo Drop
- **Shape:** `pickup_item(cargo)` → `enter_vehicle(plane)` → `plane_takeoff` → `fly_through_checkpoints` → `drop_payload` → `drive_to_zone(landing)`.
- **Knobs:** cargo item, plane tag, runway/checkpoint/drop-zone anchors, crate count, min altitude, speed range.
- **Levers:** narrower drop zone, crosswind (future), more crates, tighter speed window.
- **Used by:** `seaplane_airdrop`. Feature flag: `plane`.

### R10 — Multi-Stage Heist
- **Shape:** `dialogue_choice(plan)` → `condition_gate(planFlag)` → `parallel_steps(prep tasks)` → `chase_target` or `damage_vehicle_to_threshold` → `deliver_item` → `escape_police`.
- **Knobs:** plan flags, parallel children, targets, loot item, safehouse anchor, wanted requirement.
- **Levers:** extra prep stage, heavier response, tighter escape timer, betrayal branch.
- **Used by:** `raul_bank_job`, `stephanie_prison_break`, `mike_therapy`, `catarina_betrayal`. Flags: `crime`, `weapons` where applicable.

### R11 — Dialogue Branch (wrapper)
- **Shape:** `dialogue_choice` → `condition_gate(flag)` → `flag_set` → later steps read that flag for different destinations/outcomes.
- **Knobs:** choices, flag effects, gate predicates.
- **Levers:** number of branches, moral vs profit trade-off, hidden flag revealed later.
- **Used by:** `lester_briefing`, `lancelot_club_deal`, `catarina_betrayal`; also embedded in R10.

### R12 — Wanted Escape
- **Shape:** `condition_gate(wantedStarsMin)` → `escape_police` → `drive_to_zone(safehouse)`.
- **Knobs:** star threshold, clear condition, timeout, safehouse anchor.
- **Levers:** higher starting stars, search-area size, timer. Flag: `crime`; timer-based fallback until crime lands.

### R13 — Door Knock & Retrieve
- **Shape:** `go_to_waypoint(door)` → `knock_door(count)` → `wait(responseDelay)` → `interact_npc` → `pickup_item`/`deliver_item`.
- **Knobs:** door anchor, knock count, response delay, responder NPC, item.
- **Levers:** wrong door, night-only response, impatient timeout.
- **Used by:** `ramon_bowling`, `travis_chaos` opener. Flag: `onFoot` (vehicle-proximity fallback allowed).

---

## 4. Chapter structure and progression

| Chapter | Theme | Missions | Unlock philosophy |
|---|---|---|---|
| Ch1 — Keys & Contacts | Learn interaction, markers, pickups, doors, ram | 01–06 | Linear intro; first three unlock the rest |
| Ch2 — Vice City Hustles | Delivery, racing, collection, escort | 07–12 | Two or three givers open in parallel |
| Ch3 — Contacts & Crews | Branching, parallel prep, repo, silent contact | 13–19 | Requires Ch1–2 completion + a planning flag |
| Ch4 — Escalation | Time pressure, wanted escapes, multi-target | 20–26 | Requires mid-game flags; higher crime tolerance |
| Ch5 — Legends & Endgame | Heists, betrayal, finale, plane mastery | 27–30 | Requires Ch4 + feature flags `plane`, `crime` |

**Unlock graph shape:** `brian_intro → {redban_boat_fetch, ken_paperwork_run} → … → rent_collection → rent_collection_ii → … → seaplane_airdrop`. `lester_briefing` sets `heist_plan`, which gates the Ch3–Ch5 heists. Validator must confirm no cycles and no unreachable mission.

---

## 5. The 30-mission index

Columns: **#**, **id** (stable), **Giver** (NPC id), **Recipe**, **Step chain** (compact, anchors in parentheses), **Teaches / new mechanic**, **Reward** (money), **~Min**, **Flags**.

### Chapter 1 — Keys & Contacts

| # | id | Giver | Recipe | Step chain | Teaches | $ | ~Min | Flags |
|---|---|---|---|---|---|---|---|---|
| 01 | `brian_intro` | redban | R1 | interact(redban_dock) → waypoint(marina_pier) → interact(report) | Dialogue + objective marker; the "Brian" contact intro | 100 | 2 | — |
| 02 | `redban_boat_fetch` | redban | R2 | waypoint(boathouse) → pickup(boat_key) → deliver(redban_dock) | Item pickup/delivery | 200 | 3 | — |
| 03 | `ken_paperwork_run` | ken-rosenburger | R5 | pickup(docs, pawn_shop) → deliver(ken) → pickup(receipt, barber_shop) → deliver(ken) | Chained deliveries | 250 | 4 | — |
| 04 | `carl_signal_hunt` | carl-hampton | R8 | waypoint(radio_tower) → wait(20s) → pickup(signal_log) → interact(report) | Observation/wait step | 300 | 4 | — |
| 05 | `ramon_bowling` | ramon-belic | R13 | waypoint(auto_stand) → knock_door → wait → interact → deliver(bowling_ball) | Knock-on-door interaction | 250 | 3 | `onFoot` |
| 06 | `rent_collection` | redban | R3 | chase(ice_cream_truck) → damage_to_threshold(35%) → pickup(rent_envelope) → deliver(redban_dock) | Chase + ram until vehicle-health threshold | 750 | 5 | `vehicleDamage` |

### Chapter 2 — Vice City Hustles

| # | id | Giver | Recipe | Step chain | Teaches | $ | ~Min | Flags |
|---|---|---|---|---|---|---|---|---|
| 07 | `bobby_promo_run` | bobby-ice | R2 | pickup(posters, thrift_lot) → waypoint(nightclub_entrance) → deliver(bobby) | Busy-route navigation | 400 | 3 | — |
| 08 | `dre_viral_stunt` | dre-king | R7 | enter_vehicle → street_race(checkpoints) → dialogue_choice(edit) | Street race + choice consequence | 500 | 4 | — |
| 09 | `bia_livestream` | bia-lux | R6 | collect_multiple(props: beach_shack, pier_end, salty_grill) → deliver(nightclub_entrance) | Multi-pickup, any order | 450 | 4 | — |
| 10 | `roxie_getaway` | roxie | R4 + R12 | interact → follow_vehicle → drive_zone(highway_overpass) → escape_police | Escort + losing pursuit | 600 | 5 | `crime`* |
| 11 | `rent_collection_ii` | redban | R3 + `ram_chain` | chase ×2 → damage_to_threshold(45%) → collect 2 envelopes → deliver | Two targets/repeat step | 900 | 6 | `vehicleDamage` |
| 12 | `carl_gator_evidence` | carl-hampton | R6 + R8 | waypoint(stilt_house_row) → wait(timeOfDay: night) → collect_multiple(evidence ×3) → deliver(radio_tower) | Time-of-day gating | 650 | 6 | — |

### Chapter 3 — Contacts & Crews

| # | id | Giver | Recipe | Step chain | Teaches | $ | ~Min | Flags |
|---|---|---|---|---|---|---|---|---|
| 13 | `ken_bribe_drop` | ken-rosenburger | R5 | pickup(envelope) → deliver(pawn_shop, 90s) | Timed delivery under pressure | 550 | 4 | — |
| 14 | `lester_briefing` | lester-crust | R11 | dialogue_choice(plan A/B) → condition_gate → flag_set(`heist_plan`) | Branching and gates; unlocks heists | 300 | 3 | — |
| 15 | `raul_recruit` | raul-batista | R4 | interact → follow_vehicle(raul_car) → drive_zone(bank_alley) | Following a moving lead | 500 | 4 | — |
| 16 | `raul_bank_job` | raul-batista | R10 | gate(`heist_plan`) → parallel(mask@thrift_lot + waypoint(bank_alley)) → chase → deliver → escape_police | Parallel prep + multi-stage heist | 1800 | 8 | `crime`* |
| 17 | `frank_repo` | frank-clinton | R3 variant | chase(repo_target) → disable_vehicle(3s) → enter_vehicle → drive_zone(junkyard) | Disable instead of destroy | 800 | 6 | `vehicleDamage` |
| 18 | `lamarr_race` | lamarr-davis | R7 | enter_vehicle → street_race(checkpoints, opponent) | Rival racer | 700 | 4 | — |
| 19 | `claudio_getaway` | claudio-speed | R4 | interact(silent: no lines) → follow_vehicle → drive_zone(bridge_midpoint) | Dialogue-free contact variant | 650 | 5 | — |

### Chapter 4 — Escalation

| # | id | Giver | Recipe | Step chain | Teaches | $ | ~Min | Flags |
|---|---|---|---|---|---|---|---|---|
| 20 | `stephanie_parole` | stephanie | R8 + R4 | waypoint(prison_gate) → wait(timeOfDay) → follow_vehicle(parole_officer) → deliver(papers) | Tail after observation | 700 | 5 | — |
| 21 | `stephanie_prison_break` | stephanie | R10 + R12 | gate(`prison_ready`) → parallel(cutters + prison_gate) → chase(escort_van) → deliver → escape_police | Multi-stage breakout | 2000 | 9 | `crime`* |
| 22 | `tony_turf` | tony-verano | R4 + R8 | interact → repeat_step(waypoint, 3 turf anchors) → interact(report) | Repeated waypoint circuit | 900 | 6 | — |
| 23 | `lancelot_club_deal` | lancelot-dance | R11 + R5 | dialogue_choice(deal/betray) → gate(flag) → pickup → deliver(nightclub_entrance **or** bank_alley) → flag_set | Branch changes destination/outcome | 1100 | 6 | — |
| 24 | `big_vape_food_run` | big-vape | R5 | pickup(food@salty_grill) → deliver(beach_shack) with `fail_on_cargo_damage` | Cargo fragility | 850 | 5 | `vehicleDamage` |
| 25 | `nico_debt` | nico-belic | R3 + R5 | chase(debtor) → damage_to_threshold → pickup(debt_cash) → deliver(downtown_plaza) | Ram then collection | 950 | 6 | `vehicleDamage` |
| 26 | `travis_chaos` | travis-philips | R13 + R6 + boat | knock_door(boathouse) → collect_multiple(crates ×3) → load_vehicle(boat) → boat_dock(marina_pier) → unload_at | Boat cargo logistics | 1200 | 7 | `boat`, `onFoot` |

### Chapter 5 — Legends & Endgame

| # | id | Giver | Recipe | Step chain | Teaches | $ | ~Min | Flags |
|---|---|---|---|---|---|---|---|---|
| 27 | `mike_therapy` | mike-townsend | R10 | dialogue_choice(therapy) → gate → parallel(pickup + waypoint) → chase → deliver → escape_police | Full heist with flavor branching | 2200 | 9 | `crime`* |
| 28 | `carlos_neighborhood` | carlos-johnson | R3 + `ram_chain` | repeat_step(chase ×3) → ram_chain(3 targets) → deliver → flag_set | Multi-target defense | 1800 | 8 | `vehicleDamage` |
| 29 | `catarina_betrayal` | catarina | R10 + R11 | dialogue_choice(trust?) → parallel(prep) → deliver → dialogue_choice(reveal) → escape_police | Finale with betrayal branch | 3000 | 10 | `crime`* |
| 30 | `seaplane_airdrop` | redban | R9 | pickup(cargo@marina_pier) → enter_vehicle(seaplane) → plane_takeoff → fly_through_checkpoints → drop_payload(3@beach_shack) → drive_zone(landing) | Momentum-based crate drops | 2500 | 8 | `plane` |

`*` Where the crime system is not yet available, these missions use the documented timer/zone fallback for `escape_police`; they must not fabricate police units.

### 5.1 Special mapping to the three brief missions

The reference brief and `tasks-todo/external/08-missions-engine.md` require three canonical IDs. They map as follows:

| Brief name | Canonical id | Index | Definition |
|---|---|---|---|
| Meet Brian (contact intro + waypoint) | `brian_intro` | 01 | R1: talk to Redban (the Brian-equivalent contact), reach marina waypoint, report back |
| Rent Collection (chase + ram ice-cream truck) | `rent_collection` | 06 | R3: chase, ram to HP threshold, collect envelope, deliver |
| Seaplane Air-Drop (momentum crates) | `seaplane_airdrop` | 30 | R9: cargo → plane → checkpoints → momentum drop → landing |

These three must be the first missions implemented and tested, exactly as Task 08 specifies; the other 27 are content authored on top of the framework they establish.

---

## 6. Coverage check (proves the "easy to create 30" claim)

- **Quest givers used:** all 22 non-playable NPCs from `data/storyline-npcs.json` appear at least once: redban, carl-hampton, bobby-ice, dre-king, bia-lux, roxie, raul-batista, stephanie, tony-verano, catarina, carlos-johnson, nico-belic, mike-townsend, frank-clinton, travis-philips, claudio-speed, lancelot-dance, ramon-belic, lester-crust, lamarr-davis, big-vape, ken-rosenburger.
- **Recipes used:** R1–R13 all appear; R3, R5, R6, R10 and R11 carry the most missions, which is intentional — those are the most reusable shapes.
- **Objective types used:** `go_to_waypoint`, `interact_npc`, `knock_door`, `wait`, `enter_vehicle`, `drive_to_zone`, `follow_vehicle`, `chase_target`, `damage_vehicle_to_threshold`, `disable_vehicle`, `escape_police`, `pickup_item`, `deliver_item`, `collect_multiple`, `load_vehicle`, `unload_at`, `dialogue_choice`, `condition_gate`, `parallel_steps`, `repeat_step`, `flag_set`, `street_race`, `plane_takeoff`, `fly_through_checkpoints`, `drop_payload`, `boat_dock`, `ram_chain`. Reserved for future content/dependencies: `neutralize_target` (weapons) and the timer-based `lose_pursuit` variant.
- **Data-only target:** after Phase 2 of the main plan, missions 07–30 should require zero engine edits; only new parameter values, anchors, and text keys.

---

## 7. Authoring workflow (step by step)

### 7.1 Adding a mission with existing objective types

1. **Choose the slot** from the index (or append to a chapter) and reserve the stable `id`.
2. **Copy the recipe skeleton** from section 3 into `data/missions/<id>.json` (or the chapter file, per the chosen catalog layout).
3. **Set the giver** to an NPC id from `storyline-npcs.json`; confirm their `questHook` matches the mission fantasy.
4. **Resolve every anchor** against `data/mission-anchors.json`. If an anchor is missing, add it to the anchor file, not as raw coordinates in the mission.
5. **Write the step chain** using registered objective types; fill defaults explicitly where tuning differs.
6. **Declare failure and retry** for each step that can time out, plus mission-level fail causes.
7. **Define outcomes:** money, items, flags, unlocks, penalty. Keep reward keys namespaced.
8. **Author text keys** for title, briefing lines, each step label, and success/failure messages. Use `{playerName}` placeholders; resolve avatars from NPC data.
9. **Set `meta.template`** to the recipe id and estimate difficulty/time for reporting.
10. **Validate:** `bun run validate:missions` (schema, refs, acyclic unlock graph, text keys).
11. **Generate the golden journey** from the recipe's scripted world-event trace; run `bun test server/test/missions.test.js`.
12. **Playtest** with the QA checklist (section 8). Note any tuning changes back into the mission data, not code.

### 7.2 Adding a new objective type (only when data cannot express it)

1. Write the contract row for the main plan's catalog (type name, params, completion, failure, events, dependencies).
2. Define the parameter schema with defaults and bounds; add it to the validator.
3. Implement the module against the plugin contract (`init`, `tick`, `teardown`, `editorMeta`). No host API imports.
4. Add unit tests for success, every failure cause, progress, and teardown/no-leaked-entities.
5. Add a recipe or recipe variant in this document and mark which missions use it.
6. Add at least two missions that use the type, so it is proven reusable rather than bespoke.
7. Update coverage targets and the public docs in the same change.

### 7.3 Debug/authoring tools to specify with the framework

- **Mission console** (dev only): start/restart any mission by id, skip current step, teleport to any anchor, force a flag, spawn a target/item, set world time, toggle invulnerability, and dump the runner state.
- **Validator CLI:** `bun run validate:missions` — prints errors and a coverage report (type usage counts, recipe usage counts, mission count, unreachable missions).
- **Golden trace recorder:** capture a scripted run's `worldView` inputs and runner outputs to a fixture, so a mission's expected behavior is reproducible.
- **Entity inspector:** show stable mission entity IDs and owners, to debug attribution and multiplayer ownership.

---

## 8. Manual QA checklist (per mission)

- [ ] Giver is present at their anchor; interact prompt appears and dialogue uses the correct avatar/name.
- [ ] Accept and decline both work; declined mission returns to `available`.
- [ ] Objective marker points to the correct anchor and updates on each step.
- [ ] Each step completes only through its declared condition; no accidental completion from ambient events.
- [ ] Failure causes (timeout, escape, destruction, cargo loss, busted/dead) each fire and show the right message.
- [ ] Retry returns to the correct state and leaves no stale entities/markers/crates.
- [ ] Reward is granted once; ledger key is `mission:<id>:<playerId>`; money/items match data.
- [ ] Save → reload → mission progress and flags persist; unlocks appear.
- [ ] With a second player in the room: mission entities don't grant them credit; they can see but not complete your steps.
- [ ] Dialogue skippable only per policy; choices are keyboard accessible; text is readable at low-res.

---

## 9. Difficulty and anti-frustration guidance

- Time limits should include a **20–30% cushion** over a competent run; the first Ch1–2 missions should be impossible to fail by accident.
- Ram targets should never require destroying the vehicle when the brief says "disable/catch"; tune `thresholdPct` and `capture_on_zero` accordingly.
- Plane drop zones scale with crate count: 1 crate early, 3 crates for the finale; widen the zone before adding speed restrictions.
- Escort distance bands should be forgiving in traffic (`distanceMax` large enough for a red light).
- Do not stack two new mechanics in one mission until Chapter 4; even then, the second mechanic should be one already seen in another chapter.
- Rewards scale with estimated minutes and difficulty, with heist missions at the top; failure penalties stay small (≤10% of reward) so retrying feels fair.

---

## 10. Text conventions

- Key format: `missions.<id>.title`, `missions.<id>.brief.<n>`, `missions.<id>.step.<stepId>`, `missions.<id>.success`, `missions.<id>.failure.<reason>`.
- Speaker values: `player` or an NPC id from `storyline-npcs.json`; avatars resolve automatically.
- Preserve each NPC's voice using their `personality`, `catchphrase`, and `questHook` from the data file (e.g. Redban's "that boat was already like that" defensiveness, Carl's conspiracy paranoia, Lester's sarcastic planning).
- Keep lines short enough for the low-resolution dialogue box; long exposition goes into multiple queue lines.
- No proper nouns from protected IP: keep the original parody names already in `storyline-npcs.json` and the established Vice Key/Turbo Vice setting.

---

## 11. Content freeze checklist

Before Phase 5 of the main plan is considered complete:

- [ ] 30 mission definitions exist with stable IDs and `meta.template` values.
- [ ] All 22 quest-capable NPCs have at least one mission.
- [ ] `bun run validate:missions` reports zero errors and ≥90% objective-type reuse.
- [ ] 30 golden journeys pass, including the three canonical Task 08 missions.
- [ ] Solo/online determinism parity holds for a sampled mission from each chapter.
- [ ] Manual QA checklist passes for all 30 missions.
- [ ] All text keys resolve in the locale bundle; placeholder and avatar lookups verified.
- [ ] Feature-gated missions (`plane`, `crime`, `vehicleDamage`, `boat`, `onFoot`) are either unblocked by their dependency tasks or explicitly hidden from players.
