# Turbo Vice performance decisions (living log)

Last updated: 2026-12-30. Primary target: Map 1 / Vice Key (`vice-key-1`), especially medium-spec hardware. This is the canonical index of decisions and evidence, not an FPS promise.

**Current status (Dec 30, 12:52 BRT):** Tasks 1-5 integrated into dev at 339c6e93; Windows hardware results below are historical measurement, not a city-wide guarantee. Task 10 remains withheld after mixed measurements, and tasks 6-9 are pending. See [ANA-CODEX-TODO.md](../ANA-CODEX-TODO.md) for all five remaining investigations. Later recovery/archive descriptions below are retained as historical evidence, not current integration status.

## Protect the gains

- Treat performance as a feature contract. Preserve player-selected draw distance, pixel scale, haze, lighting, silhouettes, readable signs, animation, collision, navigation, simulation and game rules. Optimize duplicate or unnecessary work before reducing quality.
- Preserve exact/conservative results and independent visibility, materials, texture ownership, authored variants and editor regeneration. Don't turn startup cost into a first-use hitch; watch memory, uploads, shader compilation and resource disposal.
- Before performance-sensitive changes, read this log and the relevant detailed report. Add/update focused deterministic checks for stable invariants, not incidental implementation strings, exact authored counts or evolving map positions. Only run approved, relevant validation; do not profile unrelated small edits.
- For material changes to rendering/streaming/load paths, compare the affected workload with the last accepted version at identical settings. Record actual measurements or state explicitly that they are unavailable. Reject meaningful regressions unless the owner approves the tradeoff. Keep source-level counts, CPU timing, real GPU timing and software renderer observations distinct. Record a decision (keep/reject/opt-in/pending) and reproduction details.
- Primary stress cohort: Map 1, 300 m effective building distance, fixed scene/route, identical viewport/render resolution, 2 px, Balanced, Sun, Enhanced, clear 11:00, autosettings off. Use actual hardware acceleration for GPU results; software-only tests are labeled. Separate cold/warm startup, first entry, cold/warm driving, CPU submit, GPU timer and frame p95/p99. Do not add overlapping CPU/GPU timings or extrapolate software FPS.
- For general city benchmarks, position the player and camera facing a representative busy street with buildings, moving traffic and pedestrians. Use a shoreline view only for water-specific changes. Also record a matched practical High graphics / Max (265 m) city cohort with both automatic settings disabled when hardware is available.
- Preserve the accepted baseline and compare before release. Do not push/deploy unapproved work.

## Established decisions (don't redo without new evidence)

| Decision | Disposition |
|---|---|
| Static city material batching, geometry-centered 48 m cells | Keep. Compatible opaque static geometry within its visibility/material/shadow/LOD group; keep glass, signs, custom shaders, individually lit windows independent. |
| Exact palm/foliage instancing and per-cell visibility | Keep. Independent placement variants, shadows and mutable editor behavior; update only changed ranges. |
| Immutable runtime road and coastline CPU caches, sparse-flat-height shortcuts | Keep. Exact ordered broad phases; editor mutability/invalidation preserved. |
| Contact shadows | Opt-in only: historical 135 m tests saved ~2.6 ms median GPU but lost directional scenery shadows; not an equivalent visual win. |
| Static sun shadow cache/dual map | Rejected: historical 300 m GPU median 6.47→6.99 ms; even ~620 fewer draws at 135 m didn't reliably improve p95; boundary and first-use artifacts. |
| Reduced normals radius / global depth-only outlines | Rejected: 52 m pass cap saved draws, GPU 5.85→5.94 ms; depth-only removes player/foliage internal edges. Existing normal fade by 82 m. |
| Broad 64 m terrain partition | Not prioritized: triangles 1.09M→633k but GPU 5.41→5.33 ms, CPU 6.0→6.3 ms, p95 17.9→18.2 ms. Added construction cost/draws. |
| Exact cross-building merge | Rejected: only one color draw saved in densest eligible 300 m sample. Independent building visibility wins. |
| Release-only split/minified ESM, immutable fingerprint chunks, precompression, lazy premium vinyl, landscape shell | Keep. Correct native fallback and actual first-frame readiness. |
| Remove pagehide resource disposal | Rejected. Warm reload improvement not repeatable. |
| Lower quality/pixel scale/draw distance | User choice, never a silent optimization or default regression. |

Historical Apple M5 results are documented in [Map 1 visual-first handoff](city-rendering-visual-first-plan.md); not current Lenovo/phone results.

## 2026-12-30 deep performance queue

Original dev baseline: `6592fefe9db25a62cbab6f377e9e6361ca4902c4`. Tasks 1–5 originally implemented sequentially by Codex GPT-6.3 Astra High; task 10 by Dot GPT-6.2 Sol High. The original local checkout reset on Dec 30 at ~10:04 BRT. A private active candidate contains Tasks 1–5, with the measured Task 5 scope narrowed to the casino. Task 10 is preserved separately for hardware comparison, not active. No recovery branch has been pushed, deployed or integrated with concurrent dev changes. Tasks 6–9 remain pending. Historical timings from the original revisions and fresh CPU-only measurements are reported separately.

| # | Original decision / acceptance criteria | Original local revision |
|---|---|---|
| 1 | Water fragment exact shoreline candidate index, preserve nearest distances and ray parity/holes/islets, surf/shallow tint/boats. 1,003 checks per eligible cell → 50 median /145 p95/256 max; texture 16→1,200 KiB, 2 MiB cap and full scan fallback. `water.js`, `water-shore-bounds.js`, `island.js`. | `72544daf` |
| 2 | Daylight dormant light pools excluded from Three shader list; ordinary day 11 points+1 spot→0, police day→3 points, dusk/night unchanged. Preserve lamps, headlights/police, shadows, stable states; first-use shader recompilation risk. `night-lights.js`. | `f7d4788a` |
| 3 | Skip server parking/driveway/boat generation online; one anchor/collision pass for doors/pickups/story, identical authored anchors/clones/garages, full Solo/server layout. `main.js`, `shared/island-layout.js`, `shared/dockside-playtest.js`, `shared/wake-up-broke.js`. | `e3fd43d4` |
| 4 | Outdoor markers separate from interior renderer imports; lazily load on entry intent concurrently with server response/fade, guard stale transitions/failures. Keep collision/doors eager, refresh/reconnect/garage/Solo. 48 modules, 636,218 raw JS bytes deferred. `door-markers.js`, `interior-world.js`, `interior-transition.js`, `main.js`. | `9717433e` |
| 5 | Conservative local candidate lists for room floor finish/contact/light/occlusion; Lucky Tide main floor 4,954,752→≤242,432 exact+19,584 tile checks. Compute each referenced indexed vertex once (box 36→24, sphere 192→52); resolution/triangle stream/normals/lamp falloff/seating preserved. No retained room cache. `floor-bake-tiles.js`, `home-interior.js`, `service-interior.js`. | `aa1112a0` |
| 6 | Outdoor scene work during interior visits: separate islet/police scene roots, culling/lighting/water; gate presentation only, retain network/simulation, restore first return street frame and garage vehicles. | Pending |
| 7 | Vehicle cold-block build/upload/closeup hitch: `world-vehicles.js` / `vehicle-closeups.js`. Reuse/budget geometry work without delaying authoritative pose, collision/boarding or adding pop-in/memory growth. | Pending |
| 8 | Pixel-art post pass: share only exactly equivalent adjacent depth reads (border clamps differ); skip normal samples only when contribution is zero. Preserve edges, pixel scale and road shading. | Pending |
| 9 | Native sign-only rendering list: avoid full scene walk while preserving ancestor visibility, world transforms, occlusion and same-frame cutaways. CPU submission opportunity, not assumed GPU win. | Pending |
| 10 | Seven static seed-independent prop factories reused finished geometry (245 placements including 151 potted shrubs); independent metadata/transforms; scoped foliage passes, skip hidden legacy driveways, reuse identical gravel/sand source pixels with independent texture tiling/disposal. Seeded and editor generation unchanged. | `8433b28d` (separate) |

## Active and archived recovery revisions

| Task | Recovered commit | Recovery evidence and remaining checks |
|---|---|---|
| 1 | `727ece6` | Independently reconstructed nearest-edge and even/odd ray index, including holes and detached islets. Full scan remains for unsupported cases, editor and non-target regions. Current Map 1 source has 1,003 full-scan edges versus 24 median / 110 p95 / 234 max tile candidates, with a 400 KiB allocation (1 MiB cap). Two focused deterministic tests passed and five water-only SwiftShader comparisons against full scan were pixel-identical. Neither is a 300 m hardware timing. |
| 2 | `ca713fb` | Restored the exact lighting code blob from the original change. No new integrated runtime validation; verify day/night and first activation before release. |
| 3 | `a062d89` | Restored the original main/placement patches; reconstructed the dockside and Wake Up Broke lazy collider callers. The equivalence intent is unchanged; the original 139-anchor equality and timings do not verify the reconstructed callers. Verify live login, mission locations and Solo. |
| 4 | `57b4f0a` | Independently reconstructed shared room-load promise and fade/visit guards with unchanged synchronous preview. Matched native static graph: 698→650 modules and 8,116,749→7,479,700 raw JS bytes. Focused transition readiness/supersession/failure and existing exit checks passed before integration. In-game first entry, saved-position refresh, reconnect and garage remain to verify. |
| 5 | `9c4f018` + guard `d6d3edd` | Active only for casino floor rasterization. Home source (including shared furniture batches) restored byte-for-byte to pre-Task 5. Tile candidates preserve authored precedence, exact per-pixel predicates, texture resolution, mesh topology and cutaways; non-casino rooms do not allocate that index. The prior broader candidate was slower in 4 of 7 counterbalanced Palm Bend bakes. |
| 10 | `ae21243` (archive only) | Exact recovered code; excluded from the active branch. Fewer generated textures but mixed CPU startup in both original and recovery comparisons. Do not promote without matched 300 m hardware and cold-start evidence. |

The branch stays based on the original commit for comparison. Before introducing it to newer dev, retain the later outdoor scene visibility fix (`5266751`) and compare its scope against Task 6. Preserve all concurrent changes.

## Fresh recovery measurements and decisions

Windows was unavailable and the cloud lacked a hardware GPU. These observations are CPU-only construction timings or static work counts, **not** a 300 m game-render result. The whole terrain and scene are always built before draw-distance culling, so an effective draw distance does not apply to these CPU stages. AMD EPYC cloud host, Bun 1.3.13, Three.js vendors from each archived revision, native CPU Canvas 0.1.80 for generated maps/signs. Detached rooms use the real `InteriorWorld.show(type, [])` with no actor roster, fade, display, or GPU work. Three counterbalanced process pairs per comparison; medians are pooled except where noted.

| Task | Recovered or guarded result | Boundary / decision |
|---|---|---|
| 1 | Actual packed Map 1 coastline: 1,003 full-scan edges; tile candidates 24 median / 110 p95 / 234 max. 400 KiB texture; first index construction 39.45 ms median across 3 fresh processes. | Extra CPU startup/memory work; GPU speed still unmeasured. |
| 2 | Ordinary daylight source configuration removes 11 zero-output point slots and 1 spot; retains siren slots when active. | Source count only, not GPU timing. |
| 3 | Adjacent pre/post warm CPU: online anchors 48.31→4.41 ms; Wake map sites + layout 51.09→9.48 ms; anchors + colliders 48.22→7.35 ms (30 samples each). | Same 139 anchors, 402 collider inputs and Wake positions by digest; leaves 63 server-only vehicles out of routine online work. Not total login latency. |
| 4 | Adjacent source graph 698→650 modules (−637,049 raw JS bytes). | Native static graph inventory, not production transfer size or first visit time. |
| 5 | Final guard `d6d3edd` vs `57b4f0a`: Lucky Tide warm 940.52→532.70 ms, first bake 1,557.29→816.65 ms; all pair medians improve. Same 576×506, 161×283 and 506×270 floor texture sizes. | Keeps casino-only benefit. Palm Bend broader candidate 458.40→504.57 ms direct CPU medians with identical observed floor/mesh bytes; prior home path restored. |
| 10 | Archived adjacent comparison: city 5,316.89→5,558.97 ms; terrain + city 10,381.18→10,461.23 ms, mixed pairs. 8 fewer generated CPU canvases; same matched building, collider, cullable and pre-cull visible mesh counts. | Held for real hardware. The archived all-tasks series also had mixed terrain+city timings, 8,970.01→9,120.04 ms; not a measurement of the active no-Task-10 branch or total load. |

Keep the active candidate private pending integration approval. See the subsequent Windows hardware results at 300 m. Measure cold/warm startup, fixed shore/streets and first entry separately, with the same rendering settings and no user saves. Do not combine CPU-stage percentages, native module counts and historical software frame results into an FPS claim.

## Windows hardware check, 2026-12-30

Before: Windows `dev` at `baf5aaf9`. After: `4acac6ad`, the same revision plus the five-task candidate (no Task 10 or broader home bake). Both were exported to isolated native-script localhost snapshots. Neither `dev` nor the live game was changed.

Windows / Intel i5-12450H / NVIDIA GeForce RTX 2050, ANGLE D3D11 hardware and valid non-disjoint WebGL GPU timer queries, Chrome 159, Legion Quiet Mode unchanged. Map 1, effective building cull **300 m**, Balanced / 2 px (960×540 viewport, 480×270 render target) / Sun / Enhanced / clear 11:00; autosettings off. Fixed cameras, moving traffic cleared for rendering. Three alternating pairs, 5 s warmup / 9 s recording for integrated GPU and 4 s / 6 s for isolated GPU. Aggregates are medians of per-run estimates, not pooled FPS.

| Comparison | Measured before → after | Interpretation |
|---|---|---|
| All five, shore | GPU median **13.96 → 10.28 ms** (−26%); GPU p95 **16.43 → 14.25 ms** (−13%); both improved in every pair. Frame median 19.8 → 16.8 ms; p95 27.5 → 23.2 ms (2/3 faster), p99 31.3 → 31.4 ms (mixed). Median 1,047 draws / 378,290 triangles unchanged. | More GPU headroom in this scene, not a map-wide FPS promise. |
| 1 — shoreline only | With the same candidate and debug full-scan toggle: GPU median **11.81 → 10.18 ms** (−14%, 3/3 faster), GPU p95 15.05 → 14.59 ms (2/3). Median 1,052 draws and 378,354 triangles unchanged; frame p95 18.9 → 20.4 ms was mixed. | Keep the exact index. No standalone frame-tail claim. |
| 2 — dormant daylight lighting only | Adjacent revisions `3acb96f4` → `d7bed40e`: fixed street GPU median 37.89 → 41.59 ms, p95 50.70 → 50.18 ms; pair results mixed. Same warmed page control (eight alternating 3 s blocks, 2 s warmup each, exactly 12 zero-output slots): GPU median **29.35 → 28.34 ms**, p95 40.16 → 42.67 ms; 2/4 paired median wins. | Fewer dormant slots verified; standalone speedup not established. Keep it separately reviewable and verify heavier street performance and dusk/sirens before promotion. |
| 3 — online anchor path | Direct CPU microbenchmark **41.65 → 1.90 ms**, all pairs faster; 139 anchors on both, 63 parked vehicles generated before and zero after. | Measures the online placement path in isolation, not live login latency. Full Solo layout is still built during Solo startup. |
| 4 — eager JavaScript | On every paired launch: **732 → 685** same-origin JS requests and **8,579,286 → 7,938,144 decoded bytes** (−641,142 B). Combined boot to first frame **6.98 → 6.81 s** median (2/3 faster, first pair unusually slow). | Native-script localhost with network cache disabled; wall time noisy. Not a production bundle transfer result or first-door timing. |
| 5 — Lucky Tide casino floor | Detached real casino room build, first **820 → 460 ms** (−44%), warm **644 → 275 ms** (−57%), every pair faster in both metrics. | CPU room work excludes cast, fade, GPU upload and door interaction. Casino only; no broader home-bake claim. |

All counts/timings are workload-specific; do not add percentages. Keep both branches reproducible and keep the candidate private until the owner approves integration. Before promotion, check normal in-game first entry/reload/reconnect, dawn/dusk and sirens, plus production bundle topology and a longer matched street route. No unrelated tests, visuals, or live account traffic were used.


## Benchmark evidence from original local commits

**Cloud browser was ANGLE SwiftShader (Subzero), software raster only. No actual hardware GPU timings.** Fixed Vice Key 300 m, 960×540 viewport /480×270 scene buffer, 2 px, Balanced, Sun, Enhanced, clear 11:00, autosettings off, moving traffic cleared. Three alternating serial pairs, 4–5 s warmup, 8–9 s frame samples. Different workloads, not additive percentages. Real GPU confirmation pending.

| Task | Original measured before→after | Caveat |
|---|---|---|
| 1 shoreline | Software frame median 442.9→221.95 ms; p95 1009→647 ms. Draws/triangles unchanged (~1,059 /379,310). | No hardware GPU inference. |
| 2 daylight | Software p95 2625→1808 ms; median CPU render-submit 148.8→113.1 ms. | Noisy 15–26 frames/run; draws varied ~3%. |
| 3 online layout | CPU anchors 62.83→2.98 ms; story colliders 65.09→4.72 ms, 20 paired runs. 139 identical anchors, identical colliders and 63 redundant vehicles skipped. | Routine only, not total login time. |
| 4 lazy interior modules | JS requests 731→683, decoded ~8.42→7.78 MB, boot to first frame 9.12→7.44 s. | Native unbundled localhost, cache disabled, 3 alternating pairs; not production transfer/entry. |
| 5 room bake | Warm Lucky Tide 789→456 ms, Palm Bend 411→159 ms; first bake 1,797→709 ms, 972→253 ms. | Detached room construction, 3 alternating pairs × six builds per room, excludes actors/fade/GPU upload. |
| 10 startup props | City build 3.06→2.58 s (2/3 pairs faster); full boot 10.88→10.37 s inconsistent, software p95 1.65→1.97 s mixed. | No proven total load or GPU gain. Keep separate for hardware validation. |

## Performance-sensitive change gate

1. Read this log before editing relevant code. Identify what the change might increase: eager imports, render passes, pipeline variants/lights, draws/shader loops, per-frame allocations/traversals, loading/baking, cache memory or GPU uploads.
2. Protect stable behavior through cheap focused structural or deterministic regression checks where appropriate (lazy loading, inactive light counts, exact caches/anchors, hidden scene work and bounded allocations). Do not pin changing authored map counts or arbitrary source strings. Add or update checks rather than disabling them to make an unrelated edit pass.
3. If materially render/load-sensitive, compare the affected workload to the accepted baseline using the same settings and intended hardware; report frame p95/p99/GPU headroom/cold startup/memory or specific unavailable evidence. A meaningful regression requires explicit owner acceptance and a recorded reason in this log. No numerical GPU budget until physical hardware baseline is measured. Unrelated small feature/UI edits don't need the performance suite.
4. Add each accepted/rejected decision with date/revision, hotspot, invariant, settings, evidence type, before/after, memory/visual tradeoff, manual review, rationale and next steps. Never claim a benchmark before running it; don't silently reduce quality to pass a budget.

Existing runner `scripts/city-render-benchmark.mjs` and startup runner `scripts/game-load-benchmark.mjs`; see linked reports for reproducible hardware command, compare 300 m benchmark-only override, actual hardware renderer and valid non-disjoint GPU timer samples. Manual review depth/shoreline/light/vehicle/room/garage/refresh/collision/lettering when touched.

## Prior reports (detailed evidence and rollback)

- [City performance plan](city-rendering-performance-plan.md)
- [City rendering rollout](city-rendering-rollout.md)
- [Map 1 / Lenovo visual-first handoff](city-rendering-visual-first-plan.md)
- [Game world cold-start](game-load-performance.md)
- [Movement and rendering audit](movement-and-rendering-audit.md)
- [Editor performance diagnostics](editor-performance-diagnostics.md)
- [Authoritative pier collision performance](runtime-pier-collision-performance.md)
