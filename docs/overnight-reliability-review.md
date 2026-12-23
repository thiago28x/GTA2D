# Turbo Vice reliability and performance review

**Review base:** `dev@5ebdddbcb12c613309e7787c7999aecff289d5d0` (Dec 23, 2026). The review lives on a separate branch; no deploy or writes to shared branches. `overnight/waifu-dates@41344ab` is separate; check compatibility in a disposable merge rather than importing it into the base. Findings classify **fixed**, **verified historical**, **recommended**, or **candidate**; a candidate is not a confirmed bug until reproduced.

## 1. Loading work cross-review

Fetched all 32 published branch heads and checked the sole PR head. No separate named loading-performance branch was visible. The accessible similarly titled project task did not contain a matching handoff. This does not rule out local unpublished or unlinked work.

| Existing work found | Cross-review |
| --- | --- |
| `a6e4377` Thiago, loading screen; `c228163` localized status | Valid loading-progress UI, not an elapsed-speed optimization. The initial HTML still loaded the map/Phone graph and preloads before its mobile viewport decision. Keep visual and language behavior. |
| `d4ef8d6` / `055d944` Thiago, production SHA module paths | Correctly changes module URLs as the running release changes and preserves Customs import maps. Dev and the Waifu branch already include this. Asset URLs still use Bun's `public, no-cache` and are served from the mutable deployment checkout; do not declare them immutable merely because they contain a SHA. The current deploy pulls into the live directory before restarting the process. |
| `6e8ec09` Thiago, Pay ’n Spray CSS in shell | Keeps the paint menu style available to a tab across a deploy without a first-open CSS request. Already in dev and Waifu. Preserve; do not move it back behind the first open. |
| `b6de837` local ETags and hot-reconnect | Warm network saves bytes via 304 responses, but conditional requests are still real requests and must remain for edit-in-place local assets. Verified in the existing dev-reconnect test. |
| `102cad3`, `6677b5a`, `e98b0bb`, `f214242` render performance | These are integrated graphics/render work, not evidence of a faster loading page. [Rollout](city-rendering-rollout.md) includes controlled draw and timing evidence, and states the physical-device gap. Keep pixel scale, graphics, culling, simulation and visibility independently comparable. |

## 2. Inventory and module boundaries

At the base: 1,264 tracked files; 853 JS/TS/CSS/HTML files (847 and 200,503 lines after excluding vendor/minified, documentation, assets and scratch paths). Source-based counts are not an assertion that every line has been audited.

| Area | Largest file at base | Safe seams to consider |
| --- | ---: | --- |
| Map editor | `map-editor.html` 9,248 lines | CSS, import/export/undo persistence, tool panel families; preserve local-only exposure and asset origin. |
| Game | `game3d/main.js` 6,074, `game.html` 2,746 | Startup (extracted), HUD/minimap, input routing and opt-in diagnostics. Keep frame and network/session state ownership explicit. |
| Shared simulation | `shared/npc-manager.js` 2,198, `shared/ground-resolver.js` 1,970, `shared/room.js` 1,676 | Extract pure path/geometry and one-off state transitions only after finding/covering concrete defects. Avoid unrelated physics changes. |
| Server | `server/index.js` 1,494 | Static entry shell/cache and socket admission, keeping route order, trust gates and configuration injection. Existing service modules already provide boundaries. |
| Art definitions | `shared/vehicle-catalog.js` 2,537, `buildings3d/recipes.js` 2,519 | Large authored tables are not hot code by length alone. Don't repartition data without evidence or changing editor writeback targets. |
| Landing | `landing.html` 2,313 | Gallery/image loading, identity gate, leaderboard. Scope a split so auth/commerce and localization do not regress. |

## 3. Verified findings and next investigations

| ID / priority | Evidence at base | State and verification |
| --- | --- | --- |
| LOAD-01 / high | `game.html` loaded 137 static module dependencies before deciding whether to create the mobile viewport iframe. Two unconditional main/Three preload links could trigger the runtime graph on the outer wrapper. | **Fixed.** Lightweight `page-entry.js`; auth/map/bootstrap only in actual game viewport. No CSS, preview art or graphics quality tradeoff. Unit and served release entry route tests. |
| LOAD-02 / high | `fetchRegionMap` silently substituted a procedural default after HTTP, JSON or schema failure, potentially leaving client/client collisions out of sync with the authored room. Normal `/me` had no bounded request; map and local playtest request also lacked one. | **Fixed.** Reconnect order preserved; map IO and account warmup overlap, speculative map fetch is bounded and non-rejecting, the game refuses mismatched map/cash-room state, tools retain fallback. Verified all ten canonical map files. |
| LOAD-03 / medium | `renderedAfterSpawn` could become true on a blurred frame skipped by the GPU throttle. | **Fixed.** Loader resolves only after a real post-spawn render, with diagnostic marks. No WebGL/hardware timing claim. |
| LOAD-04 / medium | Hidden landing gallery background images use eager `src` for all four original screenshots even though the foreground alternates say lazy; thumbnail duplicates are full-size. | **Verified candidate for fix.** Four eagerly declared originals total 806,948 bytes before browser scheduling. Keep fallback and accessibility. |
| LOAD-05 / medium | Every exact-SHA game module is still conditionally revalidated in Bun. The release file on disk can change between pull/restart. | **Recommended.** Stage self-contained/immutable release directories first, then let immutable JS/CSS skip network revalidation. Never cache HTML, dynamic maps or auth that way. Focused localhost measurement can quantify the conditional request count, not end-user latency. |
| LOAD-06 / medium | `game3d/net.js` can remain in CONNECTING/AWAITING_WELCOME without its own attempt timeout when a socket stalls; the loading watchdog reschedules in both states. | **Candidate to reproduce.** Use deterministic fake socket before any connect/rejoin policy change. |
| PERF-01 / high | The static runtime module graph remains ~6.0 MB raw / ~1.94 MB per-file gzip and 455 distinct resources at base. Game CPU steps additionally build terrain, meshes, batches and actor materials before first draw. | **Recommended.** Measure cold/warm RTT cost, parse/eval and release/version cache separately from layout build/GPU. Try immutable release content, stable vendor URLs, then lazy optional menus or a few production chunks; do not permanently worsen dev hot reload. |
| PERF-02 / high | Native Rust Harbor submitted ~2.14m triangles in the existing fixed Low software census; not comparable to frame rate or to Vice Key. | **Recommended.** Profile physical PC/phone at fixed quality and same deterministic route. Do not lower fidelity as a blind performance fix. |
| PERF-03 / medium | Full-frame recurring HUD, traffic and NPC paint adjacent to renderer throttling are potential CPU costs. | **Candidate.** Use existing phase measurements/draw-free deterministic counters to validate before changing code. |
| REL-01 / high | Complex guest/logged-in/reconnect/save transitions in server and shared room. | **Queued.** Review authoritative state, timeouts, and stale/duplicate events with local fixture replay. Don't call paid or production providers. |
| MOD-01 / medium | Editor and game shell are large and combine types of responsibilities. | **In progress.** Game startup extracted and statically isolated; target cohesive boundaries and cold effects, not arbitrary file-count goals. |

### Reproduce startup measurements

Run `bun scripts/audit-startup-graph.mjs` from the repo. It records raw bytes and estimated per-file gzip, covering reachable **static** imports plus explicitly identified entry and preload roots; excludes runtime mesh, other assets, auth latency, CPU parse/compile and GPU. Browser preload subtree behavior depends on engine. Measured checks:

| Source graph | Base | Startup split |
| --- | ---: | ---: |
| Modules before mobile viewport decision | 137 / 1,290,092 raw bytes | 4 / 9,988 |
| Shell-declared eager preload subtree | 455 / 6,031,861 | 0 |
| Static modules through auth preparation | 137 / 1,290,092 | 12 / 53,355 |
| Full static runtime plus entry | 455 / 6,031,861 | 460 / 6,038,495 |
| Vice Key authored map (unchanged) | 763,919 raw bytes | 763,919 |

This shifts work off the outer shell and reduces pre-auth transfer; it does not make the entire JS graph smaller. Compare clean HTTP caches and warm repeats separately. Use `performance.getEntriesByType("mark").filter(p => p.name.startsWith("tv:"))` on the actual game document (rotated iframe on touch) to locate auth, map, terrain, city and actual post-spawn render. `tv:modules-evaluated` includes top-level boot awaits/work; it is not pure transfer. Record browser and device, commit, network throttling, mode and island. Compare p50/p95 over repeated clean and warm runs. Focused Bun checks: `bun test server/test/{startup-bootstrap,mobile-orientation,local-dev,dev-reconnect}.test.js` (17 tests, 437 assertions).

### Release cache follow-up

**LOAD-05 fixed for the opt-in staged path.** `static-routes.js` now owns the
existing allowlists, content types, release and local-dev rules, and injected
shell; `server/index.js` protects the same local/admin conditions. With
`GAME_RELEASE_ASSETS_DIR` configured for a numbered release, game HTML plus
relative modules, maps and Customs frame come from the exact committed
snapshot, including up to two verified predecessor snapshots for old tabs.
Only snapshot assets get `public, max-age=31536000, immutable`; HTML and
unversioned assets retain their existing cache policy. The local fallback and
protocol refresh behavior remain unchanged. Also fixed selecting a language
that the browser explicitly rejected with `q=0` in the injected shell.

- Disposable Git/Bun test changes the source after committing, then proves
  current shell and lazy files do not mix, older CSS/modules/maps still have
  their old bytes, a disallowed old release or backend path is not served,
  and immutable headers and conditional fallbacks are correct.
- Rehearsed against actual `origin/main@38a210a` without deployment: staged
  current v20 plus the prior two Git revisions in ~1.1 seconds and 181 MiB;
  byte-for-byte shell/main match and no backend files. The initial subprocess
  pipe closed early on the real asset set, so staging now uses a bounded
  temporary archive and verifies completion before publication.
- The staged policy can let browsers use cached modules without a revalidation
  trip. Actual browser timings and old client protocol compatibility remain
  unmeasured. No production setting or deploy command was executed; see
  [deployment opt-in](release-assets.md).
- Focused checks: 20 tests / 493 assertions (release snapshots, route guards,
  dev ETags, viewport and startup).

### Landing and public entry follow-up

**LOAD-04 fixed.** Keep the first full-size cover as eager/high priority and
show tiny proportional previews for the other three. Gallery selection
loads the same full-quality original when needed. Captions, mobile swipe,
keyboard arrows, buttons, disabled-motion and the first no-script slide stay
intact. Pausing by focus, hover, hidden document and off-screen visibility is
independent; no perpetual animation callback when paused. Progress moves with
a transform rather than changing layout width every frame.

- Static eager full-size images: **4 / 806,948 B → 1 / 109,092 B**. All four
  preview assets total **10,562 B**, so at most ~**687 KB** of original hero
  bytes leave the initial discovery path even if every tiny preview loads.
  Selected/autoplay slides still request high resolution. No LCP timing claim.
- Google SDK/config now starts on opening sign-in, with one bounded attempt
  and retry after transient failure; no provider request on an unopened
  landing page. The below-fold leaderboard starts once near the viewport.
- **LOAD-07 fixed:** blocked browser storage no longer breaks the public
  landing shell; failed persistence shows a clear localized sign-in message.
  Direct play shares only in-flight ticket requests, retries a transient
  failure and ignores stale login/session results.
- **MOD-02 fixed:** landing HTML **2,313 → 1,800 lines**. Split landing page,
  gallery, Google loader and pure session/ticket handling; runtime HTML
  still injects its config and localized links. The production shell uses
  exact-SHA paths for its new module, existing attribution and translation
  scripts; staged deployments pin both landing and game shell HTML.
- Focused verification: 13 tests / 391 assertions across gallery, sign-in
  boundaries, staged landing/game assets, production headers and local dev.
  The Google SDK implementation was tested with a fixture, not a live sign-in.

### Realtime and visible first frame

- **LOAD-06 fixed:** bound browser socket-open and room-WELCOME separately;
  stale events cannot complete a newer attempt. Backoff resets only after
  successful admission. Never silently reuse a possibly spent one-use ticket
  or change a friend room. A successful reconnect retains the last island
  but not old room/queue parameters or queued indoor/character inputs.
- **NET-01 fixed:** recover a socket that remains open but receives no valid
  server packets. Hidden tabs and long suspended intervals get a new
  observation window when active. Authentication termination and explicit
  disconnect cancel all timers.
- **NET-02 fixed:** caller-supplied socket hosts are no longer trusted on a
  public game page. The transport follows the configured service; a loopback
  page can still select a loopback development fixture. Only the game's active
  authenticated session is used.
- **LOAD-08 fixed:** if modules finish but the real player camera never draws,
  the visible loader fails with its localized refresh message instead of
  spinning forever. A hidden tab waits rather than being penalized for paused
  rendering.
- Extraction: `socket-endpoint.js` owns endpoint and rejoin URL decisions,
  separate from the game client's lifecycle and packet processing.
- Verification: 16 focused tests / 188 assertions; virtual stalled sockets,
  hidden/visible heartbeat and loader, auth-close behavior, stale events, and
  a real disposable loopback signup → welcome → reconnect → same-island
  welcome. No live account, provider, or browser use.

### HUD hot path and interaction labels

- **PERF-03 partly fixed:** vehicle card/speed formatting and touch action
  rendering are now in `vehicle-hud.js` and `touch-action-hud.js`.
  Over 60 unchanged simulated frames the real controllers performed **zero**
  DOM/style/attribute mutations after the initial write; vehicle price was
  formatted once. This is a write-count fixture, not a device FPS guarantee.
- **HUD-01 fixed:** localized touch action text now also has a useful
  accessible label when the contextual tooltip is empty, and text cannot
  accidentally overwrite the two-span vehicle prompt on every frame.
- **VEH-01 fixed:** last-used vehicle cleanup now matches the destroyed
  vehicle's ID, not a damage event object.
- The 10-second car info flash, urgent fire display, shop labels, dynamic
  health/locale changes and name/price precedence are preserved. Main entry
  shed ~90 lines for the cohesive controllers. 11 focused tests / 84 asserts
  across frame HUD and realtime; 483-module browser-target build passed.

### Minimap rendering

- **PERF-04 fixed:** static minimap raster is built once when the HUD first
  draws, not up front while disabled or hidden. Dialogue, hide-HUD, touch
  chat and interiors do no minimap drawing. The exact authored outline,
  holes, roads, footprints, colors, projection and track navigation are
  preserved; out-of-crop actor icons now skip Canvas calls.
- Replaced per-draw filtered/concatenated patrol lists and cloned remote
  marker lists with iteration over existing read-only collections.
- **HUD-02 fixed:** same-text interact prompts now invalidate on a language
  change instead of keeping outdated labels until the prompt changes.
- `minimap-hud.js` removes another ~160 lines from game main. Six focused
  draw-free tests / 53 asserts cover projection, clipping, visible/hidden
  states and resource failure; no visuals/FPS were claimed.

### Media streaming and music state

- **AUDIO-01 fixed:** versioned M4A assets have the correct `audio/mp4` type,
  advertise and honor a bounded single byte range, and do not treat a weak
  or stale conditional range as an exact match. Bun already handled simple
  ranges on some file responses; this makes the headers/fallback intentional.
  Verified actual 3.16 MB local asset `HEAD`, 2-byte prefix, suffix, 416,
  conditional 304 and stale full-response fallback. No live playback tested.
- **AUDIO-02 fixed:** ordinary crossfade starts only after the next audio's
  play promise resolves; rejected and timed-out buffering do not fade out
  the current song. Superseded attempts cannot commit the wrong song.
  Respect hidden/unfocused pause, gesture retries, remembered volume,
  exclusive Rusty Anchor transitions, and display one label write per track.
- **NET-03 fixed:** unavailable, disabled and unknown map admission results
  go to the lobby instead of repeating a failed attempt. A local playtest
  map error remains visible without generating additional retries.
- `music-controller.js` removes another ~190 lines of media state from
  main; one-shot WebAudio/SFX remains unchanged. 17 focused tests / 152
  assertions and a 485-module browser-target build passed. Subjective
  crossfade timing/device playback still warrants a normal manual check.

### 8. Static assets that follow the running release

- **Fixed:** The Harbor mascot's branded texture walked two directories up from its module. That resolves by accident at the site root, but discarded the SHA segment in a versioned game URL. It now resolves inside the current or retained release, including the exact space/case in the filename.
- **Fixed:** The sealed Admin shell, entry script, and specific frontend state module can now travel together. GET/HEAD only, exact running SHA only, with no changes to operator API permissions. Shared staging already includes the helper, and the two top-level files are now part of the archive.
- **Verified:** Static scan checks literal module-relative assets at both URL depths (13 paths across 556 browser/shared modules). Two loopback cases / 60 assertions exercised old-tab mascot texture, fresh Admin script and its allowed helper, wrong helper paths and methods, and stream ranges. No browser or production request.

### 9. Do not download ordinary far-away cars before entering a room

- The existing hot stream already delivers vehicle metadata before the first nearby state. New clients explicitly opt into a smaller welcome. Older clients and the Story Workshop stay on the full welcome. Owned, occupied, reserved, scripted and mission cars are not deferred. Other players' private story entities remain excluded. The diagnostic total stays separate from nearby metadata.
- The client now skips paint, wing and decal derivation for metadata-only vehicles. Their first nearby state still builds from the same latest metadata.
- In-memory fixture using real first-five maps and default traffic, deterministic spawn, 68 m interest (encoded message bytes, not latency or FPS): Vice Key 13,642 → 2,716 (125 → 19 records); Mangrove Bay 4,653 → 2,576 (37 → 17); Rust Harbor 9,602 → 1,263 (89 → 5); Pelican Strip 6,122 → 2,451 (52 → 16); Coral Heights 6,719 → 1,640 (57 → 8). See `scripts/audit-welcome-vehicles.mjs`. Full production welcome size varies with progression and spawn.
- 11 targeted checks / 77 assertions, including two simultaneous real loopback clients (opted-in and legacy), an out-of-range vehicle entering interest, metadata before its first hot frame, and private story ownership and reserved vehicles. No browser playtest.

### 10. Separate rendering controls from gameplay

- `game3d/render-settings.js` now owns renderer preferences, camera sliders, draw-distance and quality adaptation, display labels and contact-shadow resource lifecycle. The game loop still decides which windows represent playable time; scenery gets the first chance to adapt. Existing graphics presets, defaults and persistence keys are unchanged.
- Invalid camera fields no longer show a false slider value or poison other settings. Values are type-checked and clamped to the same renderer ranges, and blocked storage still permits in-session camera changes. No new UI copy.
- 4 deterministic controller checks / 30 assertions (blocked storage, valid/malformed values, selection and locale changes, adaptation, disposal); 486-module browser-target build. Main gameplay coordinator fell to 5,457 lines from 6,074 on initial dev. The static dependency audit shows no cycle through any new settings/entry/HUD module; the existing world-layout SCC is `ground-resolver → road-furniture → island-layout → ground-resolver`.

### 11. One owner for a menu shortcut

- `menu-keys.js` now routes E/Q/Escape and feedback once to the topmost open menu. Q no longer slips through an open non-cycling menu into a bar action, and the chosen layer keeps its own sound behavior when a new layer is inserted. Modified/composing/default-handled keys do not trigger gameplay shortcuts. Pausing releases the horn and held aim-fire along with movement.
- 5 focused checks / 37 assertions, including repeating Q, input fields, unsupported topmost actions, ordering and passive overlay sound. No new key bindings or UI copy.

### 12. Footprints used by layout without importing layout

- Pure lot and building dimensions, authored asset footprint lookup and sign defaults now live in `shared/building-footprints.js`. `shared/island-layout.js` is 1461 → 920 lines and still re-exports the original API for editor and other callers. Road furniture gets size data without evaluating room/layout construction. The game's reachable static import graph has **no cycles** after eliminating the original world-layout SCC.
- Direct comparison to the prior tree: 1,148 preset/generated footprint cases, full road layout including junctions and furniture, and 2,800 collider/anchor/parked-vehicle records equal across all 10 authored islands. 8 focused existing checks / 90 assertions and a 487-module browser-target build. This is a module boundary, not a claim of faster gameplay.

### 13. Keep unchanged scene render buffers

- A resize notification or graphics quality toggle used to rebuild all color/depth, normals and post targets, even at unchanged internal dimensions. The game now resizes its display and its exact per-pass buffers independently. One CSS pixel can change the display without changing the world-grid target at 2× pixel scale; switching normal outlines only replaces or releases the normals pass. Native scale still skips the extra copy; all formats and depth precision are unchanged.
- In a 60-event unchanged-internal-size fixture at pixel scale 2, the original code would recreate all 3 targets at each event; the actual Three objects now survive every event (0 disposals after initial allocation). Pixel scale, orientation changes and quality toggles still update textures, dimensions, uniforms, camera aspect and old-target disposal. 18 focused checks / 632 assertions, no actual GPU timing or browser result.

### 14. Scan fewer scenery entries during ordinary movement

- An 8 m conservative camera window narrows only static scenery candidates. Recenter, quality/preset changes, new entries and overview transitions run the full reference scan. Visibility, foliage callbacks, distance/lighting cutoffs, exact line endpoints, LOD hysteresis and active/dynamic vehicles/NPCs/players use their original tests. No meshes or graphics settings are changed.
- Real authored scene-builder CPU fixture, median of 7 warmed 5,000-update paths at Medium draw distance: Vice Key (1,333 static entries) 145.18 → 53.09 ms, ~401 candidate entries between recenterings; Rust Harbor (2,545) 347.96 → 38.12 ms, ~179; Mangrove Bay (583) 60.69 → 46.50 ms, ~418. This profiles only culling work, not GPU performance, frame times in gameplay, or FPS. Reproduce with `node scripts/benchmark-static-cull-window.mjs`.
- 19 focused checks / 855 assertions across deterministic desktop/overview paths, exact visibility and foliage callback order, range boundaries, shadows, LOD and existing foliage tests. No browser launched.

### 15. Interior entry and exit respect the latest room state

- The old 210 ms fade callback could restore an obsolete exterior position after reconnect or after a newer interior entry. The fade now has one current owner and WELCOME cancels it before installing the authoritative spawn. The newest street pose can replace the exit position, but street vehicle/interest updates are still consumed during the fade rather than losing the parked vehicles' first update.
- Briefly stop world movement, interactions and cash pickups while changing layers. Miscellaneous late shop results no longer unlock a pending exit; rejected stale/already-cleared exits send the real visit state and release the lock. No dialog, cost, fade duration or eligibility changes.
- 38 targeted checks / 498 assertions covering late replacement and WELCOME, newest exterior pose, signed-in first ride+diner, actual door state and economy, plus the realtime join tests. Browser-target compile checked; no browser/manual playtest.

### 16. Fullscreen map pins keep their authored inventory

- Opening the map computed its mission catalog, building-anchor lookup, shop/home/civic pins and property matches on every overlay frame. The new `island-map-pins.js` builds static pins lazily once, then updates only the live NPC positions/player and the property/garage records when ownership changes. Order, labels and exact pin positions are unchanged.
- On real authored maps with exactly equal pin data, 1,200 warm catalog calls (median of 7) fell from 69.51 → 0.31 ms on Vice Key, 63.39 → 0.28 ms on Rust Harbor and 21.14 → 0.23 ms on Mangrove. This is catalog CPU only, not all map rendering or FPS. Repeat with `bun scripts/benchmark-map-pins.mjs`.
- 2 targeted checks / 314 assertions include 60 live-moving frames, lazy construction, filtering and purchase/access refresh. No browser.

### 17. Place fullscreen map labels without rescanning distant pins

- `map-label-layout.js` preserves the same slot, bounding box, pin and hit order. Reuses ring perimeter offsets, checks only the relevant X range for pin overlap in dense views, avoids per-candidate objects and remembers stable system-font widths in the overlay. A screen-grid prototype was rejected because its allocations cost more than the original loop.
- Exact reference parity on 128 seeded layouts at desktop, narrow and mobile dimensions, plus cell/boundary cases (2 checks / 131 assertions). Synthetic CPU-only 120-pass medians at 24 / 70 / 130 / 220 visible pins: 2.26 → 1.48 ms, 29.84 → 12.48 ms, 249.27 → 113.19 ms, 401.54 → 177.35 ms. This is label packing with fixture text widths, not browser rendering, GPU or FPS. `bun scripts/benchmark-map-labels.mjs`.

### 18. Keep the map pins on the rendered camera frame

- Fullscreen pins now draw from the same frame as the actual overview camera. Opening the overlay no longer projects first against the prior camera, and it no longer has a separate rAF drawing over a throttled or unchanged WebGL view. Closing clears stale hit targets and releases a drag; unavailable Canvas2D leaves the 3D game frame running.
- 6 focused map checks / 457 assertions for current-frame projection, selection, close/capture cleanup, pin ownership and exact label placements. No browser test.

### 19. Replan routes with the same turns and less search work

- The mission/full-map router now holds its A-star frontier in an indexed min heap rather than recomputing the priority of every open intersection at every step. A decrease keeps the original insertion rank, so ties resolve to exactly the same turn, and reconnecting two roads still depends on the unchanged crossing, grade and clearance checks.
- 1,050 actual routes across all 10 authored maps retained exactly the same coordinates and first-road marker; tests also matched a seeded reference frontier, equal-priority updates, and all existing bridge/shore/mission-driveway cases (16 checks / 3,394 assertions).
- CPU-only 210-route medians with a warmed actual road graph: Vice Key 17.09 → 11.23 ms, Rust Harbor 41.65 → 20.99 ms, Mangrove Bay 6.59 → 5.36 ms, Coral Heights 10.40 → 7.15 ms. This is route searching and snapping, not graph startup, visible frame time or FPS. Reproduce with `bun scripts/benchmark-mission-frontier.mjs`.

### Integration status

- Independent renderer/editor, server/persistence, entry/data and NPC collider changes are merged with their original branch commits as second parents, only on `overnight/reliability-performance`. Details and benchmarks remain in their separate review notes. NPC immutability uses the exact same collider helper as gameplay, preserving ordered pushes.
- In a disposable merge of the initial integrated checkpoint and the separately published Waifu feature, both authored diner and real multiplayer visits, solo reload, contact discovery and companion emotes remained compatible. The feature branch itself was not merged into this review branch. Rehearse the final heads again before any deployment.

### 20. Map Editor drafts cannot retarget a different island

- The browser draft fallback used the selected island only as a fallback for normalization. An older draft stored under the wrong key but naming a different valid island could therefore be restored into this editor, then serialized with the active island's ID. The draft store now checks explicit region claims first, preserves old aliases for their real island, and does not replace or discard foreign/unreadable bytes. The current island can write to a separate recovery slot if its old primary slot is unsafe.
- With blocked storage, the auto-save preference no longer stops editor initialization; manual Save File remains available. The explicit Reload action retains its existing meaning of discarding the current island's compatible local draft only.
- 13 map/editor checks / 84 assertions including local loopback bad-file recovery and isolated browser-storage stand-ins. Both inline editor scripts parse. No browser, no authored map changes.
