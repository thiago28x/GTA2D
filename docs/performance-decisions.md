# Turbo Vice performance decisions (living log)

Last updated: 2026-12-30. Primary target: Map 1 / Vice Key (`vice-key-1`), especially medium-spec hardware. This is the canonical index of decisions and evidence, not an FPS promise.

## Protect the gains

- Treat performance as a feature contract. Preserve player-selected draw distance, pixel scale, haze, lighting, silhouettes, readable signs, animation, collision, navigation, simulation and game rules. Optimize duplicate or unnecessary work before reducing quality.
- Preserve exact/conservative results and independent visibility, materials, texture ownership, authored variants and editor regeneration. Don't turn startup cost into a first-use hitch; watch memory, uploads, shader compilation and resource disposal.
- Before performance-sensitive changes, read this log and the relevant detailed report. Add/update focused deterministic checks for stable invariants, not incidental implementation strings, exact authored counts or evolving map positions. Only run approved, relevant validation; do not profile unrelated small edits.
- For material changes to rendering/streaming/load paths, compare the affected workload with the last accepted version at identical settings. Record actual measurements or state explicitly that they are unavailable. Reject meaningful regressions unless the owner approves the tradeoff. Keep source-level counts, CPU timing, real GPU timing and software renderer observations distinct. Record a decision (keep/reject/opt-in/pending) and reproduction details.
- Primary stress cohort: Map 1, 300 m effective building distance, fixed scene/route, identical viewport/render resolution, 2 px, Balanced, Sun, Enhanced, clear 11:00, autosettings off. Use actual hardware acceleration for GPU results; software-only tests are labeled. Separate cold/warm startup, first entry, cold/warm driving, CPU submit, GPU timer and frame p95/p99. Do not add overlapping CPU/GPU timings or extrapolate software FPS.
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

Original dev baseline: `6592fefe9db25a62cbab6f377e9e6361ca4902c4`. Tasks 1–5 originally implemented sequentially by Codex GPT-6.3 Astra High; task 10 by Dot GPT-6.2 Sol High. **Recovery note:** the cloud checkout unexpectedly reset on Dec 30 at ~10:04 BRT. Original local SHAs below record prior work and evidence, are not remote commits, and must be recovered/recreated and revalidated before they are claimed present in any new branch. Production unchanged. Do not infer an implemented feature from this document alone. Tasks 6–9 remain pending.

| # | Decision / acceptance criteria | Original local revision |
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
