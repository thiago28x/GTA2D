# Turbo Vice performance decisions (living log)

## Catch of the Day Studio draft, 2027-01-02

The load-on-demand game iframe view only creates a plane mesh, one articulated passenger, three small stowed props and one active floating parcel in the isolated run. It uses the existing frame loop, no new lighting, render targets or passes, and takes its state from the loopback Studio inspector. Map Editor projects handles only while the draft is open and the camera or points have changed; the clearance index is loaded on demand. No live campaign effects or hardware timing claim.

## Unified NPC Studio presentation, 2027-01-02

Studio only: the same 1 px render, warm key and fill, soft single shadow map, fine outline and fading ceramic floor apply to all previews. The normal pass reuses the color pass shadow map. The 1 px default increases preview color/depth/normal target use for formerly 2 px presets; user controls are retained, and there are no changes to the game renderer or gameplay NPC assets. Diva3 is the only revised mesh: 778 triangles compared to the earlier 790, with a larger palm-mounted tote and an opt-in reference pose. Four actual Studio presets and the three orthographic Diva3 views were inspected; no hardware frame benchmark.


## Bad Influence nightclub lighting, 2027-01-02

Only Bad Influence uses the new actor material variants, colored rim and warm key, tile highlights and two slowly moving cone meshes. Actor variants share source textures and reuse one material per original, restoring originals on exit/rig disposal. The other indoor venues keep their existing actor shading, and the club keeps its two existing nearby fixture lights. The acrylic floor uses one decorative draw and one instanced draw for soft dancer reflections. The beams add two color-only draws; there is no extra render, reflection buffer, point light or shadow pass. No changes to room layout, map distance or graphics defaults. Reviewed matched portrait frames, a wide dance floor, amber VIP booths and the ordinary avatar in local Map 1 Solo. Physical-GPU timing was not measured.

## Solo Scene Director, 2027-01-02

The capture runtime and cast rigs load only on the explicit localhost developer Solo page. Normal sessions do one inactive director check at camera update and keep existing render passes, lighting and NPC LOD. Takes reuse articulated NPC meshes, emotes and overhead CSS; staged rigs are disposed after completion or cancellation. No online route, render setting change, or hardware performance claim.

Mission presentation (2027-01-02). Publish Dockside objective changes on chase phase transitions while keeping high-rate poses on the existing owner-only event. The current step carries only authored chatter overrides. The client keeps one pending cue, drops stale dialogue on phase changes and updates the stat text only on changes. Synthetic room transitions and a stationary Chrome delivery checked. No renderer changes or hardware timings.

Mission Studio vehicles (2027-01-02). Send one catalog record per referenced model. Only expanding a vehicle loads the existing on-demand dealer renderer. Closing the card, switching missions or starting play disposes it. Chrome verified no Three.js request before expansion and a single open van or bike preview. No hardware timings measured.

Mission Studio (2027-01-02). Reading and editing story copy starts no sandbox runtime, renderer or state polling. Playtest refreshes the map snapshot on catalog request. Returning to the editor unloads the frame and stops polling. Verified lazy runtime creation and a Chrome Dockside delivery jump. No gameplay rendering changes or hardware timings.

NPC Studio Style A, 2027-01-02. Opt-in test-page preset only. Custom low-poly details are vertex-colored and merged per articulated limb with one shared material per preview; resources are disposed on a preset swap. No gameplay or crowd roster changes and no new textures. On rebuild, NPC Studio alone now defaults to 2 px instead of 3 px and neutral key/fill, without mutating the shared shader chunk. The higher default resolution makes Studio targets larger but adds no render passes or lights. The Style A reference view opts into 1 px and lazily adds one tiled floor mesh while the street stage is hidden, reuses the existing key/fill lights and shadow target, and restores Studio settings on exit. Direct mesh comparison with the supplied crop reviewed; in-browser and hardware timings unmeasured.

## Authored Meadow Grass brush, 2027-01-02

Opt-in foliage patches share three lazy blade geometries and one material. Gameplay batches the patches by 18 m cell and density, using ordinary grass-distance and frustum culling. Wind, world-space color swells, sunlit wave sheen, and player/vehicle grass parting are vertex-only with shared uniforms (player bender updates only while `outdoorScene.visible`); no blade objects, collision, textures, shadow casting or extra normal-pass draws. Grass binds visual-polish uniforms and enables `receiveShadow = true` so sun lighting and cast shadows match the terrain. Upgraded from sparse single strips (48–127 2-segment blades) to dense multi-blade 3-segment curved tufts (~245 / ~430 / ~600 blades per Light / Meadow / Lush clump; ~1.2k / ~2.15k / ~3.0k tris per clump) and tighter `2.35 m` brush spacing with `0.45` rim scale floor so painted fields form a continuous carpet without isolated rim specks; vertex load scales with painted coverage, hardware GPU timing unmeasured. Editor patches stay selectable. Authored maps are unchanged except `vk-lot-3` trailer parking fix.

Sidewalk curbs and ramps (2027-01-01). Widened concrete sidewalks (`standard` 1.0→1.6 m, `wide` 1.7→2.2 m, `boardwalk` 1.5→1.8 m per side) and raised curb height (~8.5 cm above asphalt). Added one shared 64×64 mipmapped ribbon-aligned concrete curb/slab/edging canvas texture (`curbSidewalkMat`, disposed on terrain teardown) and one shared tinted apron material reusing `sidewalkTex`. Crosswalk curb ramps and unpaved-entrance apron ramps are built directly into existing sidewalk strip meshes via extra width/station subdivisions with vertex colors—no extra ramp meshes, decals, lights, or per-frame work. Focused road visual, sidewalk route, planter and static layout tests pass; hardware GPU timing and in-game visual review pending.

Wake Up Broke companion (2027-01-01). Reuse Luana's existing named body and pause its patrol during the job. One articulated passenger remains visible in the closed cabin. Follow collision probes only run while walking and chatter checks are throttled. Lifecycle tested, hardware frame cost and appearance unmeasured.

Last updated: 2026-12-31. Primary target: Map 1 / Vice Key (`vice-key-1`), especially medium-spec hardware. This is the canonical index of decisions and evidence, not an FPS promise.

Printed shirts, 2026-12-31. Tropical torso faces use twice the texel resolution per axis and a shared 12x14 sleeve print per palette. This increases atlas memory for printed shirts. Materials remain cached without extra geometry or per-frame painting. Sleeve reuse checked. Hardware timing and visual review pending.

## Pirate patrols, 2027-01-01

Vice Key coverage follow-up. Six single-boat zones along dock routes bring the startup fleet to 16. The extra boats add simulation work and can increase nearby rig counts. The existing shared routing budget, client build limit and combat caps still apply. Headless Solo received patrols on all three previously empty routes. Hardware timing is unmeasured.

Vice Key now starts actual crewed boats in the authored zones instead of generating hulls for an attack. The authored boat count controls the patrol, independent of pursuit chance; a 0% zone is still visible. Short checked water legs reuse civilian navigation and a separate spatial grid handles nearby patrol snapshots, encounters, and collision avoidance. Civilian boat counts and berth timings are unchanged. Pursuit rolls are still probed at 0.75-second intervals and separately limited to two simultaneous fights and three attacking boats. Returning crews keep their hull and ID. Defeated crews clear their wreck and refill only after a delay and out of view.

The client keeps its lazy view, one rig assembly per frame, interest cutoff, batched hull, and existing wave/wake and animation systems. Cost is now present near active patrols even when nobody is fighting, not just around pursuers. Local Solo screenshot confirmed a patrol rendered at North Passage. A 100-second simulation on the saved Vice Key map with normal marine traffic started 10 boats in 8 zones; the north swimmer and south speedboat got patrols in their first snapshots. All 10 ship IDs survived, with no sampled navigation-clearance failures. The pirate step alone measured 1.32 ms median / 3.60 ms p95 in that run, not whole-room or GPU timings. Patrols check exact positions and share a two-leg-search-per-step budget.

## Poors exterior polish, 2026-12-31

Fasteners, rust and chipped paint reuse the existing texture canvases. Extra trim, supports and vehicle fittings add static geometry, with small details in existing detail groups where available. No new lights or per-frame work. All 13 catalog presets built with finite transforms and mesh attributes using vendored Three.js and a stub canvas. Appearance, GPU timing and memory cost remain unmeasured.

## Wrecked traffic, 2026-12-31

The room confirms RPG impacts to the shooter and uses existing height and roll snapshot fields for the launch and rebound. Room-controlled rockets skip duplicate client target scans. One temporary soot material per wreck replaces painted materials without mutating shared geometry or textures. Restore the originals on reuse or disposal. Airborne flames use the capped particle pool. Hardware timing and in-game review pending.

## Rocket impacts, 2026-12-31

Sample the surface once per explosion for ground effects and particle floors. Keep airborne effects at impact height. No additional meshes or frame work. Hardware cost unmeasured.

Rocket flight now rejects distant candidates with axis bounds before testing the nearest intersection along each step. Client and server share the check. Removed a per-step position clone. Hardware timing unmeasured.

## Aircraft exits, 2026-12-31

Goose and Mustank tail gear now use short struts in an independently visible group, hidden above 0.3 m altitude. The existing vehicle transform updates visibility without scene traversal. This preserves the tail wheel as an independent batching boundary and may add a draw per affected vehicle. Hardware timing and owner visual review are pending.

Falling uses the existing player skeleton, elevation and animation fields. Abandoned helicopters use the existing coasting simulation, rotor transforms, roll and impact effects. Fixed-wing replay receives flight phase during flight so a water landing clears cruise even at zero horizontal error. No new meshes or lights. Three room scenarios covered simulation and takeoff replay. Visual review and hardware timings remain unmeasured.

## Fixed home cutaways, 2026-12-31

The mansion cutaway now also covers standard homes, Casa del Azulejo and Jake’s stilt house. Campers retain their own rendering. Floor polygons are projected onto each wall once at build time for angled garages. Each update checks room bounds before polygon membership and tests the camera segment against adjacent panels. Full partitions can add indoor draws compared with shared low trim. Fittings share the wall batch and hinged fridge doors inherit its visibility. No outdoor work or extra lights. Three geometry checks passed and five Solo layouts were inspected. Hardware timing and memory impact remain unmeasured.

## Mansion interiors, 2026-12-31

Maravilla, Tidelens and Aurelia build and cache each plan on first use. Furniture meshes stay in the indoor renderer and use the existing baked lighting. No new real-time lights or Map 1 placements. These homes and Magnolia now batch each full-height wall with its fittings. Independent cutaways add draws for partitions that previously shared a low wall mesh. The renderer computes room adjacency once at build time and checks the camera segment against the occupied space's panels on updates. Other homes retain their existing cutaways.

Three ground-floor connectivity tests passed. Checked entry, exit, wall visibility and furnishings in local Vice Key Solo previews of all four interiors. Hardware frame timings, load and memory impact remain unmeasured.

## Vice Key ground finish, 2026-12-30

First art-only pass reuses the existing 32/64 px sidewalk, plaza, parking and asphalt canvases in Map 1. User observed rapid shimmering at overlapping road junctions with contrasting curb vertex gradients. The revised pass keeps the existing vertex buffers and assigns matching asphalt colors across road ribbons, openings and end caps. It also enables trilinear minification and mipmaps only on the four small paving canvases to reduce texel crawl (under 10 KiB additional RGBA mip storage). No mesh/draw count, texture base resolution, shader, shadow pass, collider, or frame-update code changes. The initial canvas painting is one-time work. Hardware timing and manual motion review remain unmeasured; do not treat this as a verified performance gain or screen-space proof.

Map 1 intersection polish: derive faded crosswalk and incoming stop-bar paint from eligible ground-level sidewalk junction arms, preferably narrower side roads. Assemble all paint as one opaque static geometry, not one mesh per stripe, at positive clearance above the graded asphalt. Rounded sidewalk cut stations reuse the original strips and leave uncut sections, driveway openings and bridges alone. Tint the existing vertical curb face via vertex colors and use consistent world-space sidewalk UVs; no coplanar extra gutter decals. A small additional vertex buffer/geometry cost and one paint draw; GPU impact unmeasured. No map or simulation changes, no other regions affected. Manual visual review pending.

Curb follow-up: trimming a sidewalk exposed terrain in the clipped corner margins. Add one opaque world-space asphalt backing mesh over those margins, slightly below the main asphalt top and above terrain. It follows the existing drape and uses the same material/color; no physics footprint edits or extra shadow pass. One additional batch, hardware impact unmeasured. Rendered five Map 1 intersections with matching actual Solo cameras at 11:00, High/2 px. First revision left two small green wedges at skewed corners; extended their backing and rerendered all five. No exposed grass at the rounded curb cutaways in these checked views. Not a hardware performance benchmark or a map-wide motion proof.

## Dockside pursuit

The Map 1 mission keeps at most two moving bikes in a wave and a 64-point road trail. Only the driver receives combat poses, about 10 Hz in pursuit plus shot events. The first local Chrome drive showed long frame gaps during gunfire and cargo loss on the second wave. The two bike rigs are now built on separate loading frames, detached between waves and disposed at mission end. Chase shots use the existing visible flash, smoke, tracer and impact with no transient point light, to avoid changing scene-wide shader light counts. Ordinary weapons keep their existing lighting. Travis reuses the loader mesh. No global traffic population, lights, shadow settings or quality presets change. The new actors and effects add work during this encounter. In a local disposable Chrome drive the second attempt reached unloading in 41 s with 39% cargo. The observer recorded peak frame gaps of 978 ms and 2068 ms in the two waves. Treat stalls as unresolved. No isolated shader attribution, matched GPU timings, frame percentiles or heap measurements.

## Dockside van doors, 2026-12-30

The mission adds a temporary rear-door presentation only during a crate handoff. It does not alter shared vehicle buffers, ordinary traffic models, simulation or quality settings; its small geometries and materials are disposed when closed or when the selected van changes. The existing solid shell remains behind a dark opening panel, so this is a shallow visual treatment rather than a modeled cargo interior. Focused mission animation checks cover opening, reset and disposal. Hardware render timings and manual in-game visual review are unmeasured; no performance improvement is claimed.

**Current status (Dec 30)** — Tasks 1–5 integrated at `339c6e93`. Tasks 6–7 have scoped CPU improvements. Task 8 retained the original shader. Tasks 9 and 10 remain outside defaults after mixed measurements. Task 11 found little discardable pose work. [Tasks 12–20](../ANA-CODEX-TODO.md) remain unmeasured. Historical Windows results apply to the measured scenes only.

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
| 6 | Hidden exterior matrix and presentation work | Accepted for CPU submission only, see Task 6 below. |
| 7 | Vehicle cold-block build/upload/closeup hitch: `world-vehicles.js` / `vehicle-closeups.js`. Reuse/budget geometry work without delaying authoritative pose, collision/boarding or adding pop-in/memory growth. | Exact road asset and returning closeup reuse below. First HD build pending. |
| 8 | Pixel-art post pass: share only exactly equivalent adjacent depth reads (border clamps differ); skip normal samples only when contribution is zero. Preserve edges, pixel scale and road shading. | Keep original. See Task 8 below. |
| 9 | Native sign-only rendering list: avoid full scene walk while preserving ancestor visibility, world transforms, occlusion and same-frame cutaways. CPU submission opportunity, not assumed GPU win. | Held for GPU comparison. See Task 9 below. |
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

## 2026-12-30 · Task 6, exterior presentation during visits

Baseline `fad00b944c88d41b9504d106b2d8b420722397a6` includes the earlier `5266751` effects fix. The previous visibility flags already prevented most draws. Three still descended into invisible groups to update matrices, and the separate islet objects had no interior gate.

The exterior parent now gates that walk and owns islet objects, traffic, police, detached parts and street effects. The fade commit controls it, including restored visits. Keep the player, room, indoor cues and shared lighting independent. Skip static and actor culling, foliage flushes, street lighting presentation, Ferris wheel and camera-dependent sky/water work when hidden. Keep haze transitions, water time and vehicle range checks for wave motion, police prediction and wheel motion, plane scheduling and rotors, vehicle simulation, door hysteresis and indoor lighting live. On reveal refresh the culling window, lamps, vehicle lights and cloud drift before drawing. Skip the one-frame brake estimate across a visit. No additional asset cache, resolution change or simulation shortcut.

**Method.** Disposable native Solo exports, local instrumentation based on `scripts/city-render-benchmark.mjs`. Map 1 at (172.6, 65.94), yaw π/4, clear 11:00, High (balanced), Enhanced, Sun (resolved from Auto at 300 m, explicit at Max), 2 px, DPR 1, auto distance and quality off. Chrome 159.0.8154.113 headless, Apple M5 ANGLE Metal, battery, low power mode off. Seed 7261, live Solo traffic and pedestrians. Wall-clock traffic was not lockstep. Injected local visits at room spawn through the real fade, bypassing only the connection guard in both exports. No server session. First garage is Palm Bend at its garage spawn. First frames measure CPU render submission only, excluding construction and fade.

Three pairs at 300 m, 5 s warmup and 9 s recording per view. Baseline first in pairs 1 and 3 at 300 m, candidate first in pairs 1 and 3 at Max. Values in ms are medians of run p50/p95/p99, before → after. GPU queries every fourth render, valid non-disjoint counts pooled. Draws and triangles are medians over all passes per frame. Lists below each table show individual paired run medians or first submits. The 300 m override was local to the harness. Its candidate game3d tree was `7e2ed038dddf77e0559ce23bb484caeab25b0f14`. Max used final tree `0a43a14336c37571c36ef38945f1b1dfdf913ed9`, also grouping wildlife and curbside cues and respecting overview on reveal.

**300 m, 960×540 → 480×270, empty cast**

| View | CPU submit | Frame interval | GPU | Queries | Draws / triangles |
|---|---|---|---|---|---|
| Street | 15.6/16.6/17.4 → 15.6/16.7/17.4 | 17.2/23.1/24.2 → 17.6/23.2/26.9 | 4.576/5.769/9.007 → 4.574/5.883/8 | 364 → 362 | 4674/995015 → 4670/994671 |
| Casino | 2.9/3.2/3.5 → 1.5/1.8/1.8 | 16.7/17.3/17.7 → 16.7/20.1/20.8 | 1.44/1.714/1.82 → 1.42/1.765/2.105 | 406 → 405 | 1040/170508 |
| Diner | 2.5/3/3.2 → 1.2/1.5/1.6 | 16.7/17.4/17.7 → 16.7/20.3/21.2 | 0.875/0.954/1.286 → 0.884/0.937/1.645 | 408 | 317/7098 |

- Casino CPU submit 2.9/2.9/2.8 → 1.5/1.6/1.3 ms.
- Diner CPU submit 2.6/2.5/2.5 → 1.2/1.4/1.2 ms.
- First street after casino CPU submit 35.7/29.2/39.8 → 34.1/36.7/25.1 ms.
- First garage CPU submit 4.9/4.5/5.3 → 3.3/3.8/3.8 ms.
- First street after garage CPU submit 18.3/16.2/16.9 → 17.1/17.8/18.3 ms.

Stock Max completed three candidate visits and two baseline visits with normal casts, parked car, night reveal and overview checks. Stopped before the aggregate report was available at owner request. No Max timing claim.

**Decision.** Accept the indoor CPU saving. All three stress pairs improved both rooms at identical submissions and geometry counts. Seven measured calls per indoor frame (distance, foliage, night, sky, water) fell to zero, saving 0.1–0.2 ms outside render and avoiding the per-frame lighting Set and siren arrays. Heap bytes unmeasured. Most savings came during render submission. Street median CPU unchanged, 6–7 moving cars and 6–7 nearby NPCs within 60 m. Frame tails were mixed and sometimes worse. In both empty rooms p95 followed run order (second slower in all three pairs). No FPS, GPU or first-street gain claimed. Check physical phone and PC gameplay, saved online reconnect, cinema and garage driving manually before release.

## 2026-12-30 · Task 7, vehicle interest and returning closeups

Keep synchronous construction and batching. In Chrome on Apple M5 (ANGLE Metal), 36 direct uncached builds including materials took 24.6 ms vs 2.2 ms batching on ecb762d5. Reuse immutable shell, door and tire buffers and painted textures for up to 40 live model/color/finish/decal/wing combinations per world. Last release frees the entry. Overflow and special shells use the original factory. Retain up to four detached intact closeups by vehicle identity, dropping them on appearance changes, eviction or clear. This trades bounded retained HD memory for avoiding repeat construction. No visual queue or change to collision, lighting or selection distance.

Matched headless Chrome microbenchmark, 960×540, ambient light, camera (0,26,29) aimed at origin, 55° vertical FOV, far plane 300. Cycle redHatchback, tanCompactSedan, yellowTaxiCab alternating #224488 and #bb3322. Six rows of six at 4 m X and 6 m Z spacing centered at origin, heading zero. Add one row per animation frame, render 60 frames per fresh manager, then add the first closeup, remove and re-enter the first ID and add again. Three managers per browser after direct build profiling.

| Measurement in sequence | ecb762d5 | Candidate |
|---|---|---|
| Total interest CPU ms | 19.6 / 15.9 / 14.4 | 7.4 / 7.3 / 5.8 |
| First six render calls including upload and gl.finish, ms | 167.9 / 16.3 / 18.1 | 21.2 / 16.2 / 13.3 |
| Next six render calls, ms | 4.7 / 4.2 / 5.1 | 5.4 / 5.8 / 4.1 |
| Frame work p95 ms | 4.7 / 4.0 / 3.7 | 3.3 / 3.2 / 3.1 |
| Frame work p99 ms | 163.3 / 12.2 / 13.8 | 18.1 / 15.0 / 11.3 |
| Frames over 16.67 ms | 1 / 0 / 0 | 1 / 0 / 0 |
| First HD build ms | 38.2 / 19.9 / 11.6 | 33.3 / 10.4 / 25.3 |
| Returning HD ms | 12.7 / 11.7 / 9.6 | 0 / 0 / 0.1 |

Three renderer geometries/textures 228/120 → 60/30, zero after clear, 612 draw calls either way. Counts exclude unrendered HD models. Frame work measures interest plus render wall time, excluding animation scheduling and HD swaps. Cold shader/driver cache order can skew first render. Warm timings mixed. No isolated GPU timer, upload-only, material-only, heap byte or city FPS claim. This fixture favors repeated variants. First HD construction remains expensive. Within the three-run limit, one Bun lifecycle case covered doors, collider pose, damage, customization, re-entry and teardown. Full Map 1 300 m and practical street comparisons, live boarding and disconnect remain unverified.

## 2026-12-30 · Task 8, pixel-art post pass

**Keep the original shader at `c25d677d`.** The candidate matched the sampled output but showed no consistent post GPU advantage. Full-frame p95 rose in all three cohorts. No runtime variant, extra target or setting change retained.

The center depth already serves both AO and outlines. The candidate reused four highp normalized depths before multiplication by camera far, only after AO sampled them and both `uv ± uTexelSize` endpoints lay inside the AO clamp on both axes. Otherwise outlines read their original raw cardinal UVs, including the two-pixel border. The eight variable-radius AO taps and Classic bloom's two-texel color offsets are separate. Zero far outline fade bypassed outlines, and zero normal fade skipped the center/right/up normal reads. The 82 m fade, orthographic behavior, glass, water mask, bloom gates and sign depth remained unchanged.

Two local Solo runs based on `scripts/city-render-benchmark.mjs`, Chrome 159.0.8154.113 headless on Apple M5 ANGLE Metal, battery. Vice Key street (172.6, 65.94), yaw π/4, seed 7261, clear 11:00, High (balanced), Sun, Enhanced, both autos off, DPR 1, 960×540 viewport. Stock Max shows 265 m with a 270 m building cutoff (135 × 2). Changing only the preset distance and haze left that cutoff unchanged, so those preliminary stress samples are excluded. The second run set the actual building threshold, static window reach and haze for 300 m in the fixture.

Original → candidate in ms. Each variant had two 91-frame blocks with a single post draw per frame, ABBA at 2 px and BAAB at 1 px. Pooled 182 valid non-disjoint post queries and 180 frame intervals per variant per row. Live traffic varied between blocks.

| Distance / scale | Post GPU median / p95 | CPU submit median | Frame p95 / p99 | Median draws / triangles |
|---|---|---|---|---|
| Max / 2 px | 1.004 / 1.445 → 0.964 / 1.497 | 15.2 → 15.5 | 21.5 / 29.5 → 21.8 / 22.0 | 4659 / 989559 → 4811 / 998621 |
| 300 m / 2 px | 0.993 / 1.453 → 1.005 / 1.636 | 16.7 → 16.5 | 23.6 / 27.7 → 26.4 / 27.4 | 4844 / 1016109 → 4743 / 1009247 |
| 300 m / 1 px | 2.032 / 3.347 → 1.994 / 2.645 | 16.6 → 16.7 | 24.0 / 27.2 → 26.3 / 28.3 | 4923 / 1026985 → 4843 / 1020199 |

Separately, alternating the draw order on identical same-frame attachments gave 31, 31 and 32 faster candidate post queries out of 64 pairs respectively. Outside timing, RGBA8 readbacks matched every pixel including borders at both scales, on Low with both styles, at the shore and inside Palm Bend with bloom off in both styles. The fixture bypassed the online guard for entry. Both shaders used the same color-pass depth texture. No separate atrium, sign overlay, PC or phone verification. Short live blocks cannot isolate the cause of frame-tail changes.

## 2026-12-30 · Task 9, native lettering traversal

**Hold outside defaults.** On `439067bd`, CPU submission and frame p95 improved in every pair. Median GPU duration rose at both distances, including all three 300 m pairs. GPU p95 improved in aggregate. Check the GPU tradeoff on the target PC before promotion. No gameplay or editor default changed.

Three r170 still walks visible branches for layer 2 when matrix updates are off. The city census counts frustum-eligible building draws, omitting other roots and traversal cost. World lettering comes from the two factories in `buildings3d/world-sign.js`. Property sale boards use ordinary textured meshes. The map editor shares the game renderer and can skip the pass. The building preview enables the lettering layer on its own camera.

A local prototype indexed the current signs at each comparison. The second run collected the actual lettering meshes in scene order during the color matrix walk, including frozen meshes, then filtered by current layer and ancestor visibility. A separate Scene borrowed the leaves with matrix updates disabled. Three kept frustum tests, materials, sorting and the original world transforms. Layered ancestor groups and non-leaf signs fall back to the full scene. No reparenting, persistent registration, duplicate geometry or depth copy. The collector relies on sign factories and the color matrix walk. A new independent layer-2 mesh or an addition between color and lettering would need special handling.

**Attribution.** At Max, a separate Scene that still visited the entire world took 10.6 ms median CPU submit and 0.4 ms in lettering in one control block. The filtered scene took 10.1 and 0.2 ms. Most of the total saving therefore appears related to separating Three's per-scene render state. Switching between lit world and unlit lettering on the same scene can invalidate light state. The exact internal cost was not instrumented.

**Method.** Two local Solo runs using the city runner, Chrome 159.0.8154.113 headless, Apple M5 ANGLE Metal on battery. Map 1 (172.6, 65.94), yaw π/4, seed 7261, clear 11:00, High, Sun, Enhanced, autos off, 960×540 DPR 1, 2 px. Stock Max (265 m haze, 270 m building cutoff) and a fixture-only 300 m cutoff, static window reach and haze. Live traffic and pedestrians varied across blocks. In the second run 11 then 5 moving cars and as many NPCs were within 60 m at sampling start. The loopback fixture switched between the original pass and collector in the same page. Three pairs, AB/BA/AB at Max and BA/AB/BA at 300 m, 5 s initial warmup, 220 ms settling and 116 frames per block. Median of block percentiles in ms, original → candidate. Full-render non-disjoint GPU queries every fourth frame, 87 per variant per distance.

| Street | Max | 300 m |
|---|---|---|
| Sign traversal visits including hidden roots, sampled | 7940 → 120 | 8194 → 120 |
| Native sign draws | 93 → 93 | 93 → 93 |
| Sign CPU median / p95 | 0.4 / 0.5 → 0.2 / 0.3 | 0.4 / 0.5 → 0.2 / 0.3 |
| All passes CPU median / p95 | 15.6 / 16.4 → 10.1 / 10.6 | 16.3 / 17.1 → 10.5 / 11.1 |
| Frame median / p95 / p99 | 16.8 / 22.1 / 22.6 → 16.7 / 17.0 / 18.6 | 17.8 / 22.5 / 23.0 → 16.7 / 17.3 / 17.9 |
| GPU median / p95 / p99 | 4.697 / 5.880 / 6.623 → 4.792 / 5.285 / 6.274 | 4.619 / 5.978 / 6.274 → 4.850 / 5.709 / 5.828 |
| Median draws / triangles | 4713 / 996207 → 4683 / 995501 | 4766 / 1022011 → 4850 / 1021241 |

The preliminary 76-frame blocks also showed higher median GPU (4.502 → 4.658 and 4.590 → 4.989 ms) and lower frame p95 (20.8 → 17.4 and 21.5 → 17.6 ms). Short windows and differing frame cadence limit attribution.

Full RGBA readbacks and ordered sign draw IDs matched on same-tick paired renders at both distances, 1 px, panel addition/hide/removal, Lucky Tide and Matinee Vice entry, camera reversal and exit. Room entry bypassed the online guard locally. One Bun case passed for hierarchy changes, cutaways, skipped lettering and state restoration after a thrown draw. The plain Scene fallback and skipped-pass cleanup were added after browser measurement. Actual editor regeneration, continuous doorway occlusion, sustained flicker, heap usage, PC and phone remain unverified. Local-only patch, test, harness and JSON are in `tmp/task9-439067bd/` on the measurement machine.

## 2026-12-30 · Task 10, Map 1 road overlap diagnostics

**Abandoned after mixed cold starts.** Baseline `2639272b` on Apple M5, Chrome 159.0.8154.113 headless, ANGLE Metal, loopback Solo, 960×540 DPR 1. The archived prop cache stayed out. One native CPU profile at default settings measured 239 ms terrain, 729 ms city and 1,933 ms to the first post-spawn frame. Time-weighted samples attributed about 280 ms to ground resolution, including 97 ms in overlap area checks and 88 ms in site clipping. Asset factories accounted for about 235 ms, including 181 ms in procedural houses. Sample estimates overlap their parents.

The local candidate screened building footprints against the road reserve in `shared/ground-resolver.js`. It counted ray crossings per polygon, including holes, and kept full clipping for containment or any edge bounds touching the footprint box. Only the building-over-road warning calculation changed. The renderer still needs override suppression diagnostics. No new cache, requests or deferred work.

Bundled comparison using the release builder and local load fixture, fresh Chrome profiles with one cached reload each, AB/BA/AB. High (balanced), Max (265 m haze, 270 m building cutoff), 2 px, Sun, Enhanced, both autos off. Medians in ms from the game marks, baseline → candidate.

| Startup | Terrain | City | Terrain + city | First post-spawn frame | Ready |
|---|---|---|---|---|---|
| Cold | 227.5 → 223.6 | 688.1 → 636.9 | 915.9 → 868.0 | 1667.7 → 1629.9 | 1668.8 → 1631.0 |
| Warm | 204.2 → 200.3 | 618.7 → 577.5 | 818.2 → 779.8 | 1492.4 → 1453.3 | 1493.0 → 1453.8 |

City and combined construction improved in all six pairs. Cold first frames were 1667.7 → 1598.9, 1679.3 → 1629.9 and **1621.0 → 1678.2**. All warm first frames improved. Terrain and city created 17 and 548 HTML canvases respectively on each load. Requests matched at 43 cold and 42 warm. Seeding Math.random (7261) did not fix the first visible workload. In the slow pair, first-frame WebGL bufferData volume was 13.8 → 34.1 MB and textures created were 53 → 234. Post-ready JS heap medians were 99 → 84 MB cold and 262 → 269 MB warm, sensitive to GC and reload timing. No causal upload or memory claim. A future comparison should pin the actual Solo spawn and camera. No GPU timers, 300 m street, chunk or room entry, editor or diagnostic parity validation after rejection.


## 2026-12-30 · Task 11, NPC poses before visibility checks

**Keep the current renderer.** On `af5f4a03`, only one ordinary idle pose per frame was eligible to skip in both samples. A detached replay with advance knowledge of the discarded actor showed no consistent saving. No runtime changes.

Local Solo Chrome 159.0.8154.113, Apple M5 ANGLE Metal, Map 1 at (172.6, 65.94), initial yaw π/4, seed 7261, live population and traffic. High (balanced), Sun, Enhanced, clear 11:00, autos off, 960×540 DPR 1 → 480×270. Fixture set building cutoff, static reach and haze for 300 m, retaining Max NPC/rider ranges of 152/192 m. Adapted the city runner on loopback. Counted actual `setPose` calls in NPC sync, then checked group visibility after sync, after distance and immediately before drawing. Columns count calls over 100 frames each, with each rejection counted once. Surviving these gates does not imply an on-screen draw.

| Scene | Poses | Distance | Further cinema hides | Hidden prop updates | Sync CPU median / p95 ms | Frame interval p95 / p99 ms |
|---|---:|---:|---:|---:|---:|---:|
| Street, 28 posed actors within 60 m | 3,402 | 100 | 0 | 0 | 0.1 / 0.2 | 19.0 / 19.9 |
| Staged curbside approach | 3,310 | 100 | 200 | 0 | 0.1 / 0.2 | 21.1 / 24.6 |

One ambient prop updated per frame and survived both gates. No separate board, rod or sidearm attachments were observed. The Solo player entered a spawned hatchback. A local approaching phase drove the handoff lock, worker, camera and mask in place of an online mission. Both additional hidden actors were outside the simple walk/idle subset. Both received a pose on the first frame back. Seated riders were present. These are instrumented baseline intervals across different scenes, with no GPU timing or FPS comparison.

**Third check.** Replayed frame 46 from each scene in a detached NPC renderer with only ordinary walking and idle actors, excluding riders, named actors, companions, falls, ejections, boarding, dancers, weapons and props. Alternated 12 pairs of 120 syncs after warmup, skipping only the known rejected pose in the second variant. Median CPU per sync was 0.0150 → 0.0150 ms for 15 street actors and 0.0133 → 0.0129 ms for 14 curbside actors. Skipping won 4/12 and 6/12 pairs respectively, even without computing visibility. Local harness and data in `tmp/task11-af5f4a03/`.

The camera target changes after sync. A previous-frame check could miss a reveal. Preserve current roots for speech, passenger door timing, fall state, ambient prop lifecycle and companion effects. These paths were reviewed in code only. No online or lower-distance validation. Revisit if a different population or shorter range produces substantially more exclusions.

## 2026-12-30 · Tidal Wave exterior

Keep the single-storey shell on the existing landmark with opaque color batches and one native lettering block. The archived model and recipe are outside the import graph. Isolated Chrome r170 mesh inspection at native scale against e9d60367 showed 23 → 12 meshes, 2,704 → 2,732 triangles and peak height 8.68 → 5.45 m. No new textures, lights, frame callbacks or indoor imports. These are asset counts only. City frame times, GPU, memory and startup were not measured for this local art edit.

Aqua Paradise follow-up. The saved Vice Key seed substituted Sunny Canary colors at placement. Preserve the authored palette during placement and preview generation. Verified generated mesh colors on the saved seed. No geometry or frame loop changes.

Aqua Paradise interior exit marker uses one static vertex-colored arch and one two-sided lettering mesh in the existing decor disposal scope. No new lights, textures or per-frame work. Checked both sides in the Chrome room preview. Hardware timings unmeasured.

## Aqua Paradise daylight sky, 2026-12-30

Replace the static 512×256 painted backdrop with the existing sky dome and cloud field for this room. The visible sky now costs cloud motion and sky draws during perspective visits. Cull clouds against the room camera frustum and hide the sky in overview. Reparent only the sky at the fade, preserving the hidden exterior parent, other rooms' clock-only path and the outdoor field's geometry, shader and drift. Reuse noon palette samples across visits. Chrome room preview at outdoor midnight and focused transition tests verified daylight and palette restoration. Frame and hardware GPU costs unmeasured.

2026-12-31 follow-up: ordinary interiors now share an off-black scene background; rooms with an authored world sky retain it. This removes the tiki backdrop texture and adds no per-frame work. Seven outdoor-scene checks pass. Hardware timing and in-game appearance are unmeasured.

Gun shop follow-up: reuse the service-room lighting profile and exclude its countertop from the existing emissive lift. No new lights, draws or frame work. The indoor bundle and outdoor-scene checks pass; in-game appearance and hardware timings are unmeasured.

## Venue night reflections, 2026-12-30

Club Marea and Midnight Bar reuse the existing two landmark slots and lamp falloff. The nearest fixtures take priority. Each facade lazily retains one instanced plane batch for broken pavement reflections and glass highlights, hidden by day, at zero strength and beyond 40 m. No extra texture, reflection camera, shadow light or car material. Keep strength adjustable, default 65% desktop and off on touch or devices reporting at most 4 GB. Intermediate settings change brightness. Zero removes the batch from rendering and excludes the new bounce fixtures.

Chrome 159, Windows RTX 2050 ANGLE D3D11, local Solo Vice Key at midnight, camera facing Club Marea, parked AE86, live actors, 1080x600 at 2 px (540x300), automatic distance and quality off. Local city benchmark fixture with fixed camera, 30 settling frames then 120 measured per block, 0/100/100/0%, 238 available non-disjoint timer queries per setting. Times in ms, off to full.

| Profile | GPU median | CPU render median | Frame p95 | Frame p99 |
| --- | --- | --- | --- | --- |
| Balanced 300 m fixture | 15.42 to 15.51 | 20.10 to 19.90 | 36.40 to 34.70 | 44.70 to 44.40 |
| High Max 265 m | 21.37 to 15.82 | 27.90 to 20.80 | 77.40 to 47.50 | 103.40 to 53.00 |

The High session drifted substantially over time. No speedup claim. Before edits on 8fe22593 with concurrent local changes, the initial closer camera without the added car measured 21.03 ms High and 22.03 ms Balanced GPU medians. An early candidate run had a 789 ms frame p99 during settling. Use the within-session comparison above for steady-state cost. First-use stalls, mobile performance, memory and cold/warm startup deltas remain unisolated. Reviewed both venues and settings in Solo.


## Vice Key nightlife population, 2026-12-30

58 authored nightlife anchors across seven venues, 13 active by day; scheduled nighttime anchors do not consume the daytime pedestrian budget. Keep the existing global population cap and nighttime ordinary pedestrian reduction. Reuse embedded seating and existing pose/prop pipelines; four new ordinary benches, one seated visitor per venue, seven smoking guests at night. Do not enable authored population in the local traffic-only NPC manager: the room owns authored pedestrians and wildlife, and rendering both managers created duplicate overlapping actors. Actual game captures at 14:00 and 22:00 confirmed one rendered authoritative actor per venue seat and no local authored duplicates. Four small venue interiors add two guests each after dark; three larger venue casts retain their existing counts. No new global lights or measured GPU/frame-time claim.

## 2026-12-31 · Beach walker wardrobe

Six additional beach styles reuse existing rigs and materials. Resolve colors at rig creation from the stable companion or actor ID, with twelve possible palettes per added style to bound paint combinations. The existing atlas lease and disposal path is unchanged. Hats, bags and sarongs can add geometry and paint variants can reduce texture reuse. No changes to visitor counts, movement, snapshot size in fields or rendering settings. Vice Key daytime spawn inspection found all six styles and multiple skin and outfit colors per style. Renderer rebuild and identity tests passed. Hardware frame time and memory impact remain unmeasured.

## 2026-12-31 Teardrop campsite

Static trim, tent panels and logs add geometry. String bulbs share four glow materials and flames share two. Firelight uses the existing glow scan and two-slot landmark pool. Nearby fixtures compete by distance. Fire is excluded from selection before dusk and the daylight source group remains disabled. No per-camper point light or extra scene traversal. Vice Key Solo showed hidden flames and zero fire intensity at noon, visible flames and warm spill at midnight. Three fixture tests passed. Hardware frame time and memory impact remain unmeasured.

## 2026-12-31 · Retired low-poly mansions

Removed the Mediterranean, Colonial, Spanish Revival, Modern Glass and Mega Palace presets and their unused legacy geometry builder. The mansion archetype now calls the existing luxury-estate builder directly; Maravilla, Magnolia, Casa del Azulejo, Tidelens and Aurelia retain their meshes, palettes and disposal path. No frame-loop or quality-setting changes. Three focused catalog/listing checks pass. Actual in-game screenshot verification is blocked by the unavailable browser automation host. Hardware performance is unmeasured; no performance improvement claimed. Historical non-Vice-Key maps and generation scripts still refer to retired preset IDs and need an authored replacement pass before reuse.

## 2026-12-31 Teardrop fire animation

One vertex-colored mesh replaces the two batched flame materials. Five tapered flames and ten sparks use fixed buffers with vertex motion driven by the existing night clock. No additional point lights, particle simulation loop or per-frame buffer uploads. The shader adds vertex math and a program variant. Solo noon and midnight captures confirmed daylight suppression and animated flames with visible embers. No hardware timing measurements.

## 2026-12-31 · Magnolia Landing

The shared door registry now includes Magnolia’s ground plan and collision data. Geometry stays in the indoor renderer. The sash windows, mantel, piano, paneling and furniture use the existing cutaway and furniture batches. The hall pattern and hearth glow bake into the single home floor texture on entry. Additional mesh detail and baked lamp samples increase room construction work. No new frame callbacks or dynamic lights. Chrome Solo on the existing Vice Key placement confirmed the door, room views and exit. Hardware timings, first entry cost and memory deltas are unmeasured.

## 2026-12-31 Belle 206

Reused the rigid vertex-color batch helper independently for the airframe and each spinning group. At the parked Vice Key Solo spawn, the vehicle subtree went from 17 meshes and 1,132 triangles to 7 meshes and 3,254 triangles. More geometry for the shaped cabin, hardware and rotor detail. No extra textures, lights or per-frame logic. Checked four in-game views. Hardware timings and memory deltas unmeasured.

## 2026-12-31 Generated helipads

Generated helicopter parking now requests a square area, subject to existing site clipping. The larger reservation can affect adjacent generated parking and foliage. As with other hidden parking, hiding its pavement retains the reservation and spawn validation. Each visible helipad uses a separate graded cap with local UVs and one 256 px texture shared per ground layer, created on demand and disposed with the layer. No extra decal geometry or frame loop. Checked Vice Key Solo and editor visibility history. Hardware costs unmeasured.

## 2026-12-31 Caravan seaplane

Flush glazing, paint and control surfaces share the airframe skin. Batch the propeller separately and reserve a second airframe material for custom finishes. The parked Vice Key Solo vehicle went from 23 meshes and 1,280 triangles to 7 meshes and 1,666 triangles. Checked pier views, white metallic material separation and the propeller axis and speed. No extra textures or frame logic. Hardware timings and memory unmeasured.

## 2026-12-31 Magnolia exterior footing

The porch and pool terrace use the existing baked mesh and indexed building parts. Removed the hidden stock porch slab. Added local collision boxes for the treads, landing, terrace, pool, columns, beds and tree. On elevated outdoor moves only, a candidate check distinguishes oversized steps from railed decks. No runtime mesh queries. Three focused tests passed including synthetic ray comparisons on the stairs. Hardware timings and in-game visuals unmeasured.

## 2026-12-31 Magnolia interior doorway

Residential entry surrounds reuse the existing header box for full backing. Split trim and Magnolia glazing add static geometry within the wall batches. No new materials or frame updates. Mesh coverage and door face depth passed a ray test. Hardware timings unmeasured.

Magnolia exterior follow-up (2026-12-31). Removed the built-in rear pool, border and reflections from the static batch and both raised surfaces from collision. Porch and footprint tests passed. No hardware measurements.

## 2027-01-01 Ambient boat coverage

Before the fix, Vice Key’s six ordinary boats were active; none entered the tested west waterfront’s 68 m interest radius for the first 100 simulated seconds. Rust Harbor and Coral Heights had no eligible pier endpoints and never initialized traffic. The fix keeps cooperative route planning and the existing fleet cap. Only refills and completed trips consider adding one underserved harbor visit. Official maps with too few piers build a short list of clearance-checked offshore endpoints once. No new render work, boat teleports, authored-map edits or parking changes. Post-fix play and hardware timing remain unverified.

### Vice Key water life, 2027-01-01

One dock supply boat per safe authored pier, with out-of-view refill and bounded clearance. No new draw distance or shadow costs beyond the new boats themselves. The normal fleet remains six and up to four supplemental moving boats use the same authoritative snapshots, models, riders and range. Through-routes are selected only for underserved water travelers and share the existing cooperative planning budget. Passing evaluates two sides only when there is a hull ahead, checks each water/traffic leg, and keeps the selected lane until rejoining. Added hulls do add normal simulation and rendering work near the player; hardware timings remain unmeasured.

## 2026-12-31 Watercraft finish

Baked rigid trim into vertex colors at build time, preserving mapped decals and splitting custom finish faces. Airboat and yacht details stay within existing batches. Stock body mesh counts from buildCar were 1 standard ski, 4 Wake Complaint, 2 speedboat, 2 sailboat, 4 airboat and 15 per yacht. Checked finite attributes and disposal with stock and custom colors using Three r187 and stub canvas drawing. No changes to simulation, visibility or frame updates. In-game appearance, Map 1 hardware timing and memory impact unmeasured.

## 2026-12-31 Teardrop cabin

The teardrop uses the existing residential room builder, wall cutaways and baked lamp bounce. Quilt, cabinetry and radio details share the furniture batch. Only the floor plan and collision data are needed before room construction. Browser build, finite attributes, cutaway switching and disposal checked. No additional frame loop or real lights. In-game appearance and hardware timings unmeasured.

## 2026-12-31 Impaled lowrider

Replaced the solid cabin silhouette with a separate hardtop and cached fitted glazing, and refined the grille and lamps. Additional static detail adds meshes and geometry; there are no new textures, lights or frame updates. Browser bundle build passed. In-game appearance, hardware timing and memory impact remain unmeasured.

## 2026-12-31 Rust Harbor exterior detail

Ten Map 3 models use the existing static finish batches. No new light sources, textures or update loops. Matched isolated Chrome WebGL daylight renders against 57057732, seed 17, 1200×900 per view. Added triangles per model ranged from 912 (slab) to 2,100 (point block). Seven retained their main-pass draw counts. Diner added one draw, club and market two each for additional paint finishes. These are isolated mesh costs before city batching. No Map 1 geometry changed. Full street frame times, memory, load and hardware GPU impact remain unmeasured.

## 2026-12-31 Model Editor furniture

The editor prepares placement bounds once per drag and updates individual meshes until editing ends. Movable pieces skip baked floor shadows during editing to avoid stale marks. Done restores regular batching and contact shadows at the new positions. No gameplay frame changes. Chromium drag, queued save recovery and reload checked with an isolated layout. Hardware timing and visual review pending.

## 2026-12-31 Coastal exterior variety

Compared against edc90074 with matched isolated 1000×750 daylight Chrome WebGL views, before city batching. The 49 Workers’ Duplex placements share three seeded profiles with the same eight preview draws including ground (290 → 518–602 triangles). Dry Dock stayed at 12 draws (1,684 → 3,152 triangles). Customs, Pawn, Surplus and Cinder each added one paint draw in sampled views. Tinwater porches added 4–12 raw draws depending on seed. Mangrove examples ranged from 13 fewer draws for Cove Sailcloth to 8 extra for a ridge lantern. Shared homes varied, including 36 extra unbatched draws for twin farmhouse dormers (seed 4558, +184 triangles). Commercial preview triangle changes ranged from −80 at Surf to +444 at Hardware. These are static art costs, not measured frame improvements. No new lights or update loops, placement records or city batching changes. No matched hardware city benchmark, GPU/CPU timings, load or memory measurements. Review in the actual streets before release.

## 2026-12-31 Rust Harbor conifers
Reused 115 leafy placements with unchanged transforms. Each of five forms lazily shares one opaque vertex-colored geometry (130–242 triangles per tree) and all share one material. Verified reuse through the editor factory. No new textures or frame work. Map 1 placements unchanged. Hardware timings and in-game appearance unmeasured.

## Mangrove Bay optional foliage
Eight editor assets each build one cached vertex-colored geometry on demand (308–1,450 triangles) with one shared material. Verified reuse through the placement factory. No map or brush changes, new texture dependencies or per-frame work. Hardware timings and in-game appearance unmeasured.

## Regional harvests
Species share the existing crop assignment, instanced drop effects and bounded hive selection. Local branch anchors are computed at mesh creation. No new update loop, textures or lights. The current Vice Key map retains 43 harvestable trees. Mangrove Bay adds 15 and Rust Harbor adds 12 trees excluded from static batching so they can shake. These are assignment counts only. Hardware timing and in-game appearance are unmeasured.

## Mangrove Bay Lowbank gallery
Five Map 2 cottages use a static loft and gallery plan. Isolated mesh builds yielded 58 children each versus 56–61 on the remaining cottages, before batching. Reuses timber and paints, with no new lights or frame updates. Map 1 unchanged. Hardware timing, memory and street appearance unmeasured.

## Mangrove Bay and Rust Harbor mesh variations
Repaired mangrove fruit anchors and varied canopies using shared parts. Map 2 replaces 19 scrub clumps with cached hibiscus and palmetto meshes. Rush blooms use the existing water batch. New cottage, veranda and workshop geometry uses the existing timber and roof finishes. Harbor balconies, tanks, container details and mast heads use static finish batches. No new lights or per-frame work.

Built 1,003 placements through the editor factory with stub canvas textures and checked finite bounds. Mangroves had 19 mesh parts, oaks 14 and scrub 7–10. Slabs and point blocks had nine meshes each, masts four, tanks three and containers two or three before city batching. These are mesh counts, not GPU measurements. Additional triangles and larger silhouettes may increase cost. No Map 1 map edits. Street appearance, hardware timing, memory and load impact remain unmeasured.

## Tree harvest feedback

The client resolves wild hosts once during world setup. Up to six additional trees stay outside static foliage batches so their original roots can shake. Fruit drops sample the landing height once and reuse the existing mesh and leaf pool limits. Depleted wild hives skip pose and glint updates once the fall ends. Three focused behavior tests passed. Startup cost and hardware frame timings remain unmeasured.

## Fruit glimmers

Nearby loaded crops share one instanced star batch using the pickup glint geometry and material. Refresh candidates after 4 m of travel and upload only active pulses within 20 m. Empty crops and hidden exteriors skip pulses. Depletion, refill and distance checks passed. Hardware timings unmeasured.

## Canopy grain and harvest effects

One lazy 32×32 nearest-filtered mipmapped texture supplies crown flecks. Mixed seeded cells copy crown UVs and sample a neutral texel on the remaining parts. This adds two floats per vertex and a texture fetch in affected cells. The mixed-cell fixture retained its triangle count and neutral bark. Mangroves previously emitted two anchor sets together, bypassing the six-point crop path.

One instanced stem batch uses cached local transforms. Glints share a sampled pulse and tree hints share one camera rotation per frame. One instanced leaf batch replaces individual meshes, sharing gravity and rotation per burst. Anchor, mixed batch and release tests passed. Hardware frame times, load and memory impact unmeasured.

## Tree contact and leaf playback

Ordinary tree trunks use an 8 m grid queried only on local melee swings. The grid shares combat contact math without changing damage or harvest slots. Cluster pivots and road median trees remain separate during static city merging, then enter foliage batching. A moving placement temporarily leaves the batch and uses the original geometry, material and local transforms. Extra per-part binding memory, transient mesh allocations on contact and differences in median cell grouping are unmeasured.

One lazy 40 Hz clip stores 60 frames of six leaf transforms (23,040 bytes of matrix data). Playback copies poses and offsets each burst to the harvest location. Empty releases skip the burst. Synthetic merged and instanced fixtures preserved triangle totals through motion and restoration. Repeated releases and empty hits passed. Hardware timing, Map 1 stress and owner visual review pending.

## Close tree melee assist
Selection uses the existing trunk grid on a swing. Held harvest rechecks at the weapon and crop cadence. Only the short facing adjustment runs between strikes. No new rendering assets or HUD elements. Three focused selection and combat tests passed. Device feel and frame timings unmeasured.

## Grouped fruit pickup
The existing proximity check samples the clock once and counts matching landed drops only when fruit is in reach. No new render objects. One claim triggers up to ten individual ledger grants and a single collection progress read. Three in-memory pickup tests passed. Live database latency and device frame times unmeasured.

## Hibiscus harvest
Replaced baked petals with one instanced flower batch sharing geometry with falling and restored pickups. No stem slots for blooms. Harvestable shrubs use the existing moving tree path. Three focused tests passed. Hardware timings and visual review pending.

## Wild hive support and melee
Bind the room's host IDs through the existing trunk grid on welcome and refill. This supersedes local source selection and keeps idle hosts in normal foliage batches. The support uses one shared box geometry and bark material. Detached hives reuse the leaf clip and replace the shell with shared hex pieces on impact. Melee examines at most six natural hosts.

A geometry ray along each support intersected the host mesh on 30 wild hives across the ten normalized authored maps and on synthetic examples of all five host families. Pelican Strip strict loading remains blocked by the unrelated mansion_spanish asset. Direct harvest and melee fall, pickup and refill checks passed. Hardware timing and in-game appearance unmeasured.

## Shorter salt-marsh reeds

Reduced reed stem and seed-head height to 40% while retaining placement and variation. No geometry counts, materials or frame work changed. Browser-target syntax build passed; mesh bounds and in-game appearance remain unverified because dependencies are unavailable. Hardware timings unmeasured.

### Vice Key water population, 2027-01-01

Owner requested five times the moving civilian water traffic after manual review. Vice Key caps increase from 6 pier-route boats plus 4 crossings to 30 plus 20; local crossing supply threshold increases from 2 to 10. Docked stock, pirate limits, interest radius, and cooperative route-planning budget are unchanged. Hardware and post-change gameplay timings are unmeasured; higher active NPC render and simulation cost is an intentional density tradeoff.

### Vice Key stable marine flow, 2027-01-01

Supersedes the fivefold cap change above: the owner reported empty startup followed by congestion. Start 20 sector-distributed free-roam boats, retain 15 routed boats and up to six supplemental crossings, count stopped ambient hulls in local supply rather than continually adding arrivals, continue completed visible legs and retire offscreen abandoned ambient boats. The previous 50-hull cap was reduced to 41 to support a steady flow. In a five-minute actual-map registry observation with two offshore swimmers, 20 boats were moving at startup; moving traffic first entered their 68 m interest radii in 5s and 6s, with at most 5 and 4 nearby hulls, and moving boats present in 290 and 292 of 301 one-second samples. The observations encountered 29 and 33 distinct moving hulls; an abandoned ambient hull was removed after being offscreen, and all 30 pier-stock registrations remained. This was an in-memory simulation, not a browser/hardware benchmark.
Party followers (2027-01-01). Active outdoor followers sample a bounded trail and probe indexed player collision only when moving. Companion height uses an optional snapshot field. Dockside caches its van-relative boarding route. Stair traversal and snapshot round-trip checked in simulation. No hardware timings or visual capture.
Party travel (2027-01-01). Closed cabins hide seated occupants, including story passengers except active window gunfire. Open seats use cached local offsets and existing articulated rigs. Swimming reuses player water checks with stationary results cached per follower. Three party travel tests passed in simulation. Visual fit and GPU timings unmeasured.
Party pace. Active followers consume player travel across short collision-checked trail segments. Idle followers retain the gap check. Simulation verified stable spacing during sustained sprint and stair traversal. No hardware timings.
Boarding timing uses the existing run pose and passenger route. Shortened the seating blend and synchronized the Dockside load timer. Three party travel checks passed. No hardware timings or visual capture.

Indoor companions reuse the existing room renderer and only search the furniture grid after steering stalls. Transient paths are weakly keyed by actor. Three simulation checks passed. No hardware timings.
