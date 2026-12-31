# Map 1 performance investigations 11–20

**Research backlog · 2026-12-30 · dev `806b82df`**

These ten hypotheses come from reading the current code alongside older game captures. None has been benchmarked or approved for implementation. The captures suggest situations to reproduce. Ignore their old shadows. For outcomes of tasks 1–10, use the [decision log](docs/performance-decisions.md).

Start with **11** for everyday city CPU, **12** for night driving and **13** for possible first-shot stutter. Each has an existing point in the frame where we can count the suspected work before changing anything. Use the [measurement protocol](#beforeafter-measurement-protocol-mandatory-for-every-material-task) for any later comparison. Pin the actual spawn, camera and actor sequence as well as the seed. Task 10 showed how different first frames can hide or imitate a gain.

### 11. Count pedestrians animated before the camera rejects them

The [seaplane view](assets/landing/20-12-26/flying-gta.jpg) puts a long stretch of sidewalk and the pier in one shot. In `game3d/main.js`, `syncNamedNpcs` combines ambient pedestrians, police, named characters and waterfront activity. `game3d/npc-renderer.js` applies poses before `game3d/culling.js` checks distance. Mission cinematics can hide another subset just before drawing.

**First check** — On a crowded street, count poses and attached props updated for actors later hidden by each gate. Repeat during a curbside handoff. If costly, investigate skipping only cosmetic pose work for guaranteed exclusions. Check the first visible pose, seated riders, passenger doors, falls, speech anchors and companion effects. Keep simulation live.

### 12. Separate camera turns from streetlamp uploads

In the [Grid Runner night shot](assets/showroom/customs/neon-grid-runner.webp), every halo faces the same camera. `game3d/night-lights.js` rewrites each visible halo matrix when the camera quaternion changes. Separately, `_syncStreetLamps` repacks several instance buffers when pole visibility changes in `game3d/culling.js`.

**First check** — Compare a parked camera, a stationary pan and a drive across a culling boundary. Trace matrix writes, actual WebGL upload bytes, CPU and GPU time. Investigate carrying the shared billboard rotation once per draw if pans dominate. If boundary crossings dominate, inspect changed instance ranges instead. Preserve flicker, lamp order, bounds and the first frame after overview.

### 13. Look for shader compilation when gunfire lights a painted car

The [metallic cherry hood](assets/showroom/customs/paint-metallic-cherry.webp) shows a different highlight from the [classic muscle car](assets/showroom/photos/classicMuscle.webp). `cars3d/paint-finish.js` supplies finish-specific shader hooks. `game3d/shooting-fx.js` adds and removes point lights for muzzle flashes, rockets and explosions on top of the light sets in `game3d/night-lights.js`. A brief flash could require new programs across many visible materials.

**First check** — Replay the same first shot and repeated burst beside stock and metallic cars, then repeat with sirens. Correlate light counts, program creation, link waits and frame p99. Investigate reuse only if stalls follow program changes. Keep every flash, avoid permanent inactive light slots and charge any preparation to startup.

### 14. Check whether Pay ’n Spray draws two full scenes

At the [Pay ’n Spray entrance](assets/landing/20-12-26/linguini-paynspray.jpg), follow the transition into the paint picker. `game3d/pay-n-spray.js` mounts a full-screen overlay and `game3d/respray-stage.js` creates its own WebGL renderer. The regular `renderGameScene` call in `game3d/main.js` has a separate draw gate. A failed preview can leave the world visible behind the menu.

**First check** — Label draws by WebGL context during entry, idle selection, drag and exit. If the world still renders behind a fully opaque stage, investigate suppressing only covered draws. Measure the first uncovered frame too. Preserve gameplay, quote expiry, purchase confirmation, context failure fallback and automatic graphics settings.

### 15. Find the cost of changing only a paint swatch

Compare the [vinyl car](assets/showroom/customs/vinyl-itasha-ember.webp) with the cherry finish. `game3d/respray-stage.js` already coalesces input by animation frame, but `replaceCar` rebuilds a model, disposes its predecessor and measures bounds. `auto-shop/garage.js` can also finish loading vinyl art during selection.

**First check** — Scrub colors on the same stock, HD and vinyl-equipped car. Separate model construction, bounds traversal, canvas rasterization, shader compile and upload. Identify which buffers actually change when only tint changes. Investigate retaining unchanged preview parts within one visit. Check late artwork, paint masks, door alignment, final shade and memory after close. Never mutate the driven car.

### 16. Follow a waypoint from the route graph to each road arrow

The minimap in the [flight capture](assets/landing/20-12-26/flying-gta.jpg) suggests a useful driving case. Pin a destination across the island and follow a divided road through a junction. `game3d/mission-nav.js` already caches routes and `game3d/mission-road-route.js` indexes segments. On route replacement, `TurnMarkers.place` in `game3d/turn-markers.js` calls `roadLaneOffsetAt` for each arrow, scanning sampled roads before reusing an old road plane.

**First check** — Separate route search, lane lookup and minimap drawing on replan frames. Count segment tests. Could a conservative local query return the same nearest original road? Compare arrow positions and headings at width changes, ties, bridges and reroutes. Graph edges may differ from painted centerlines.

### 17. Measure collision-list construction during aiming and rocket fire

`game3d/main.js` builds combat targets for aim preview, actual shots and projectile effects. `game3d/shooting-fx.js` requests targets inside the rocket loop. The movement index in `shared/static-collider-index.js` supports small radii, so it cannot directly answer a long weapon sweep.

**First check** — Compare aiming without firing, automatic fire and overlapping rockets on a dense block. Count full collider scans, temporary objects and GC pauses. Investigate ordered static candidates for the exact weapon range or swept segment. Keep moving targets fresh after each detonation, preserve blocker order and thin-pole exceptions, and always recheck actual shots.

### 18. Trace one beach refill from the room to hidden meshes

Behind the [diner parking lot](assets/showroom/customs/paint-metallic-cherry.webp) the beach occupies only a sliver of the view. When a registry changes, `shared/beach-collectibles.js` combines all registries and `shared/room.js` broadcasts a snapshot. `game3d/beach-collectibles-view.js` reuses matching IDs but constructs new multipart rigs before its distance check.

**First check** — Record a refill with one player beside the water and another inland. Compare changed IDs, bytes, decode time, new mesh nodes and how many ever draw. If hidden rigs dominate, investigate separating pickup state from visual allocation. Measure the next fast approach for hitches. Preserve room time, protected visible finds, pending claims, reconnect and unknown catalog IDs.

### 19. Check mobile speech bubbles for forced layout

The [garage HUD](assets/landing/20-12-26/linguini-paynspray.jpg) shows how many screen regions can compete with an interaction prompt. On touch, `game3d/world-speech.js` requests obstacle bounds while speech is active. `touchSpeechObstacles` in `game3d/mobile-hud.js` queries multiple elements and reads their rectangles. `game3d/main.js` also changes prompts and reads their dimensions.

**First check** — Capture a phone browser trace with silence, ambient speech and a moving conversation beside a vehicle. Attribute layout flushes to specific reads after writes. Investigate grouping reads or reusing unchanged bounds only if layout time spikes. Verify animated notices, translated text, dialogue, rotation, safe areas and touch targets.

### 20. Count audio automation after leaving a vehicle

Use the [seaplane](assets/landing/20-12-26/flying-gta.jpg), a sampled road car and a walk along the diner frontage. Once audio is running, `updateSfx` in `game3d/main.js` calls `fadeDrivingLoops` repeatedly on foot. It schedules zero targets for engine, road, propeller, rotor and other channels alongside the sampled audio lifecycle in `cars3d/studio-engine.js`.

**First check** — Count repeated Web Audio events per second and measure main-thread and audio-thread work after the fade settles. Investigate scheduling unchanged fades only on transitions if the browser still spends time on them. Listen for clicks or stale loops across rapid reboarding, failed sample loads, mute, focus changes and Pay ’n Spray.

---

## Historical brief for tasks 6–10

**Original assignment (closed):** Finish the remaining five investigations (tasks 6–10) on the existing `dev` branch, sequentially. Implement the safe, worthwhile optimizations fully, measure each one before committing, and document the outcome. Do not just deliver a list of suggestions. Main goals: better real GPU/frame performance and loading times on medium hardware, especially Vice Key (`vice-key-1`). Look at game-specific implementation details beyond basic draw distance/culling.

## Start here

- Read `AGENTS.md`, `TODO-SYNC.md`, `docs/performance-decisions.md` and its linked prior reports. Follow the repository's direct-to-dev workflow; no task branches/worktrees, no resetting/force pushing dev. Fetch/pull the latest `dev` before starting, preserve concurrent edits, claim only your own changes, and commit each accepted task separately. Do not promote to `main` or deploy. Do not push unapproved experiments.
- As of Dec 30, 2026, accepted tasks 1–5 are already on `dev` via merge `339c6e9302ef8077b53d65c2afb9f29c69fa5463`. Newer commits (including bike spots, pier watercraft and settings) are intentional. At handoff latest observed dev was `bc0f8e78`; use the latest actual HEAD, NOT the old experimental base. Do not reapply 1–5.
- Earlier task 10 was investigated by Dot, but its experimental implementation was withheld because results were mixed/slower. Task 10 here means finish that investigation with a more targeted measured fix, or explicitly document a well-supported rejection. Do not ship the previously rejected broad cache approach unchanged.
- Owner asked to preserve art, resolution/pixel scale, view distance, lighting, atmosphere, effects, geometry, collision, NPC and vehicle behavior, multiplayer/network and save semantics. No reducing graphics or quietly changing settings to get better numbers.
- Owner prefers manual gameplay testing and does not want unrelated tests, builds, screenshots or lengthy broad suites. Targeted performance measurements are explicitly requested. Add/update cheap focused deterministic guards where appropriate; run only scoped needed measurement/invariant checks, report what remains unverified. Don't change authored map content just to pass tests.

## Before/after measurement protocol (mandatory for every material task)

- General **city performance: put the player and camera looking down a representative busy street** with buildings, nearby cars, moving traffic and pedestrians. Use a shoreline camera ONLY when specifically measuring water. Pick a safe reproducible street pose (existing runner's street default is x=172.6, z=65.94, azimuth=PI/4; check that view is genuinely a busy street on the current map). Freeze time, seed/population/traffic schedule and camera. Keep traffic and NPCs in both samples for realistic city load; if a separate isolation cohort clears traffic, label that cohort clearly and never present it as normal gameplay.
- Main stress cohort: **effective 300 m building distance**, Map 1, High graphics (UI High = internal `balanced` on this build), 2 px, Sun shadows, Enhanced, clear 11:00, fixed viewport and DPR (prior 960x540, 480x270 scene render). Stock presets: Near 65, Low 95, Medium 135, High 180, Max 265 m. Stock Max is NOT 300 m. Use a local benchmark-only 300 m override in isolated served snapshots (do not ship as a settings/default change), verify effective active preset `buildingDist`. Also record practical High graphics, actual Max 265 m at a representative gameplay viewport. Disable automatic draw distance and graphics quality for both. If needed, measure other actual game settings separately, synchronized.
- Use physical hardware if accessible (owner PC: Intel i5-12450H, RTX 2050, Windows, ANGLE D3D11; prior Legion Quiet Mode left alone). Record browser/WebGL renderer, GPU timer-query support and valid non-disjoint samples, power mode, viewport/render buffer, exact settings, revision, pose/route and traffic. Never mix SwiftShader/software timing and hardware GPU FPS. Do not claim an actual GPU gain from CPU or counts.
- Existing `scripts/city-render-benchmark.mjs` supports `--baseline`, `--candidate`, `--baseline-ref`, `--candidate-ref`, `--profile street`, `--pose x,z,azimuth`, `--presets 4` (actual Max 265 m), `--gpu`, `--runs`, `--seconds`, `--warmup`, `--viewport`, `--quality balanced`, `--hour 11`, `--power-mode`; no `--auto-quality`, `--auto-distance`, or `--clear-traffic` for standard city cohort. Instrument only disposable loopback snapshots; use git archive or separate disposable export, not active game state, not live login/save. For 300 m use verified local harness override; check effective value. `scripts/game-load-benchmark.mjs` can measure local Solo startup with `--url http://127.0.0.1:PORT/game.html?offline=1 --hardware --runs 3 --out ...`, not its production URL default. Use `server/game-bundle.js` metadata when necessary to verify actual release static chunk topology. Never touch live account data.
- At each task, capture baseline on last accepted revision, candidate at same settings. Run at least three counterbalanced alternating pairs after warmup when possible (5 s warmup, 9+ s sample for stationary GPU; choose longer drive/entry cohorts as relevant). Keep power mode/background load stable; use medians of run medians plus p95/p99 frame times, GPU timer medians and tails, CPU submit/phase timings, draws/triangles, upload/cache/memory if relevant. For cold load disable caches/fresh profiles and measure first useful frame and phases; separately measure warm/first entry. Don't add overlapping CPU/GPU timings or sum percentages. If noise exceeds gains, repeat a targeted isolated comparison or withhold.
- Scope: water/lighting/graphics GPU, interior visibility and transition CPU+GPU, vehicle first-block hitches frame p95/p99 and build/upload, sign pass CPU submit and GPU, startup prop build phases and total first frame. A static reduction can support a decision but not a measured FPS claim. No invented budget or result. If hardware unavailable, say so, report CPU/structural evidence honestly, keep mixed candidate separate.
- Save raw numbers and decisions to `docs/performance-decisions.md`, including exact revisions, accepted/rejected/pending, invariant, settings, observed tradeoffs, and manual verification still needed. Commit the accepted changes (and doc update) only after comparison; record no-gain experiments without committing regressive feature code.

## 6 — Stop outdoor-only presentation work when actually indoors

**Investigate:** `game3d/main.js` `setOutdoorVisible`, `enterInteriorLocal`/exit and the late frame loop around `drawDistance.advanceHaze`, `drawDistance.update`, foliage flushes, `nightLights.update`, `skyWeather`, `ambientPlane`, `island.water.update`, `animateFerrisWheels`, `garageDoors`, `policeView.update`. Inspect `outdoorScene`, independently rooted islet objects and direct-scene police/vehicles/effects. Dev already includes a visibility fix around `5266751`; do not undo it or merely duplicate it. Determine which update paths still do expensive visual work with no visible output, and which scene roots aren't properly hidden.

**Implement:** own a coherent outdoor-presentation-visible state based on actual outdoor visibility, not just `interiorState` (it flips before entry fade hides the street). Suspend only proven outdoor presentation and flush/visibility work while hidden; keep authoritative NPC/vehicle updates, network, physics, timestamps, state transitions, mission logic, indoors lighting/tanks/actors and garages. Mark dirty/update on reveal; refresh distance, terrain/material state, foliage, sky, lighting, water phases, transforms before the first displayed outdoor frame. No stale/camera flash, no hidden outdoor objects creeping into casino/cinema/garage/interior, no extra overhead when outside. Restore correctly on normal enter/exit, saved interior refresh/reconnect, rapid crossing door, simultaneous garage/vehicle effects, day/night and overview. Account for `island.water` motion vs sim dependencies separately; do not just skip all time/physics work.

**Measure/accept:** fixed actual useful interior (e.g. Lucky Tide and one smaller room) at matched visuals, before/after outdoor calls/allocations, CPU submit, GPU and frame tails. Short street baseline and first street frame / first garage reveal; count hidden-work reduction. No optimistic claims if visual passes already eliminated or CPU costs negligible.

## 7 — Remove vehicle first-interest and close-up mesh creation hitches

**Investigate:** `game3d/world-vehicles.js` `updateInterest(snapshot, removed)` and metadata/upgrade replacement path, `game3d/vehicle-closeups.js`, model factory `buildCar`, `batchVehicleBody`, `DrivableVehicle`, upload/animation/material disposal. Cold snapshot for a newly approached block synchronously creates/batches models. Current reuse pool is keyed by net ID, bounded to 40 inactive vehicles; it will not help unseen cars. Profile construction, batching, material variants, closeup replacement and first GPU upload separately; trace repeated geometry builds per car recipe/trim/paint/decal/wing and any redundant metadata rebuilds.

**Implement** the measured hotspot: share immutable geometry/texture resources only for exact model/variant keys and independent per-instance materials, transformations, physics, damage/deformation, doors/wheels, lights, decals/upgrades and ownership. Keep disposal/ref counts correct and cache bounded (including island change, disconnect and eviction). If prewarming or incremental budgeted visual construction is beneficial, establish authoritative vehicle state/position/collision/interactions immediately; never delay a driveable car or make it disappear/pop visibly in front of the player. Cheap fallback visual must remain credible and same pose; no unnecessary closeup replacement on repeated interest. Do not clone mutable parts or conflate locked/story/player/NPC/sinking/boats/planes.

**Measure/accept:** repeatable fresh high-traffic block/route, identical vehicle sequence/positions; measure first sighting CPU build, first upload and p95/p99/long-frame counts, memory and repeated re-entry. Include near-car boarding, customization, deletion/disconnect, returning to a reused vehicle, and no regressions in normal street GPU or collision.

## 8 — Reduce redundant samples in the pixel-art post-processing shader

**Investigate:** `game3d/renderer.js` post shader and depth/normal/AO/outline math; identify truly redundant reads, exact coordinates/offsets, depth conversion and common evaluations. Existing AO and outline neighboring depth taps can differ at screen borders (clamp vs raw), so blindly merging them is wrong. Existing normal fade is already ~82 m; previous broader depth-only/reduced-normal technique was rejected (lost character/foliage internal edges and no measured GPU gain). Also inspect redundant work when a feature weight is exactly zero, preserving profile toggles and bloom/glass behavior.

**Implement:** coalesce only mathematically identical samples at identical texture coordinates and precision; carefully handle edge/border behavior. Skip reads only when contribution really vanishes (uniform/profile or proven zero branch) with exact visual equivalence; avoid divergent branches that cost more, duplicate sampler variants, or wider shader recompiles. Preserve pixel scale, style settings, depth/AO contacts/road shading, foreground character/vehicle details, foliage, glass/water, all other interiors and bloom, sign-depth usage. Do not change AO radius or outline style/quality as a shortcut.

**Measure/accept:** per-pass GPU timer on busy street High/Max and 300 m, same geometry and visuals; include 1/2 px, low/high profiles, screen borders and interior use when relevant. Compare same-frame output/depth semantics with focused invariants; report effect on full-frame p95, not just fewer shader instructions. Keep original path if no reliable gain.

## 9 — Avoid full-scene traversal for native-resolution sign lettering

**Investigate:** in `game3d/renderer.js` after post/copy pass, native sign pass changes camera layers to `WORLD_SIGN_LAYER` and calls `renderer.render(this.scene, this.camera)` again. It disables matrixWorld auto-update but Three still traverses the scene and builds a render list for only the signs. `buildings3d/world-sign.js` handles layer marking and depth sampling; inspect `game3d/city-render-census.js`, generated sign roots, dynamic add/remove and editor/model previews. Determine CPU render submission cost (not assumed GPU cost).

**Implement:** a lightweight sign-only render root/list or compatible proxy arrangement that avoids walking all unrelated world meshes, but preserves sign render order, world matrices under hierarchy/parent visibility/layers, frustum and occlusion by main scene depth, depth capture and pixel scale, transparent/material state, shadows where appropriate, per-frame dynamic sign/cutaway visibility. Register/unregister on island load, editor regeneration, building/interior entry/exit, object deletion/disposal, and same-frame visibility/camera changes. Don't reparent actual sign meshes in a way that breaks model ownership, resolve transforms incorrectly or duplicate GPU resources. Existing global renderer state restoration (`try/finally`, layer mask, background, autoClear, world matrix updates, sign depth) must remain safe.

**Measure/accept:** fixed dense street with multiple signs, count traversed nodes and CPU submit for nativeSign pass, total frame and GPU timer; compare signage readability and occlusion through doors/roof cutaways (casino/cinema/interiors), exterior/buildings/editor, no ghost signs or flicker. If small/no gain, document and do not ship a complex registry.

## 10 — Finish Map 1 asset-generation and load-time investigation

**Important:** do not reintroduce the old broad attempted static-cache patch as-is. Earlier inspection found 245 authored placements across seven truly seed-independent prop factories including 151 potted shrubs (counts are historical diagnostics, not hardcoded assumptions), repeated rebuilding/traversal of unrelated geometry during foliage batching, and legacy driveways produced then hidden where authored lot paving takes over. `buildings3d/props.js` `createPottedShrub`, `buildings3d/archetypes/bungalow.js`, `buildings3d/street-props.js`, `game3d/world.js`, `game3d/foliage-instances.js`, `game3d/island.js`, `shared/ground-foliage-cache.js`, generated gravel/sand texture code and runtime city/lot paving are starting points. Prior exact candidate saved eight CPU canvases and preserved matched mesh/collider counts, but recovered CPU city stage 5316.89→5558.97 ms, terrain+city 10381→10461 ms, mixed; original city 3.06→2.58 s with mixed boot 10.88→10.37 s. NO reliable overall gain was proven, and task 10 is NOT on dev.

**Investigate fresh:** profile actual cold terrain/city, recipes and expensive mesh/texture generation, repeated identical canvas rasterization and uploads, unnecessary traversals vs CPU/GPU memory lifetime. Isolate individual costs; consider narrowly targeted seed-independent geometry reuse (only exact immutable recipes), avoid duplicate work instead of cloning a giant object cache, traverse registered foliage inputs instead of unrelated city meshes, and skip creation of known discarded legacy surfaces only once current authored paving ownership is proven. Check unrelated repeat hot paths if the old suspects aren't dominant. Do not share mutable material/texture state, tiling/transforms or dispose shared resources while instances exist. Keep independent authored variation, randomized seeds, collision, visibility and editor/Models Studio regeneration exact. No giant caches, extra requests or buying load speed by shifting to first-use hitch.

**Measure/accept:** cold/warm Map 1 three+ alternating pairs, CPU terrain/city asset generation phase, native and real bundled startup as appropriate, ready-to-first-frame, allocation/canvas counts, upload/memory and later chunk/room first-use stalls. Busy rendered city frame comparison if changes affect GPU. Share only targeted proven wins; reject any mixed/slower change, document candidate and why. Do not chase a convenient but irrelevant microbenchmark.

## Existing verified results and guardrails

- Hardware baseline `baf5aaf9` vs candidate `4acac6ad`: **shoreline-only** all five GPU median 13.96→10.28 ms (-26%; 3/3), p95 16.43→14.25 ms; draws 1047/triangles 378290 unchanged. Shore specifically, not city-wide FPS. Isolated indexed shoreline T1 11.81→10.18 ms (-14%, all three). Exact shoreline candidate lookup (1003→24 median candidates), fallback and boundary/parity preserved.
- T2 daylight omitted 12 dormant zero-output slots; standalone hardware was inconclusive/mixed (warm same-page 29.35→28.34 ms median, p95 40.16→42.67, 2/4 faster), not marketed as proven standalone gain. Preserve properly visible sirens/headlights/dawn/dusk; remeasure busy street if affected.
- T3 online layout 41.65→1.90 ms (139 anchors identical; skip 63 unused parked vehicles; full Solo layout still required), not total login. T4 native startup 732→685 requests and 641,142 fewer decoded JS bytes; boot→first frame median 6.98→6.81 s variable. Actual first door/reconnect and production bundle topology remain unverified. Ensure lazy interior builders don't accidentally become eager (follow static chunk imports from bootstrap/main and Solo in `server/game-bundle.js` metadata; native unbundled request reduction isn't proof of release split).
- T5 casino-only floor build cold 820→460 ms, warm 644→275 ms (3/3). Wider home/furniture optimization was mixed/slower and reverted; do not reintroduce blindly. Keep first-door readiness and exact lighting/finish precedence.
- Owner manual observation same machine high graphics and max distance limit: 27→31 FPS (~15% higher; uncontrolled, auto settings may differ). Primary next city comparisons must be realistic, busy street; stop presenting shoreline results as general city FPS.

## Deliverables and order

1. Complete #6 then #7 then #8 then #9 then #10; record each result before starting next. If unable to prove a performance gain, keep regression out of dev and still report what was investigated and why.
2. Each accepted optimization: focused implementation, appropriate deterministic guard, benchmark before/after, doc entry, separate Conventional Commit on dev. Use owner-approved test scope only. No surprise visual changes, no deployment.
3. At end, summarize per-task actual measured results, caveats, rejected/pending items (not fake wins), commit SHAs, and hardware/verification limits. Update the living log and TODO-SYNC with concise status. The owner will manually inspect gameplay; do not require source-code review.

