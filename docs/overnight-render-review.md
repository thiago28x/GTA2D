# Render, world and editor reliability review (Dec 23)

Isolated review branch `overnight/reliability-render` from reliability-performance `cfb55e7`, with no edits to island data or shared refs. Static audit baseline `5ebdddb`. All reported timing is local CPU-only; no browser, GPU or FPS measurement.

## Phase 1 — map editor file-boundary correctness (fixed)

**P0:** The island select handler used to change `activeMapId` before its asynchronous file load completed. A pending auto-save or Ctrl+S could serialize the outgoing scene under the incoming island ID. Racing loads could replay stale files, and overlapping saves could write older state after newer state. On a read error the old fallback could silently substitute defaults for the authored file.

- New `game3d/editor-map-session.js` provides a latest-request generation, committed loaded map ID, strict read/apply and per-map ordered write queue. Pending or incomplete map scenes cannot be saved. The exact old map remains committed until the new file is validated and applied; older reads cannot apply; older write acknowledgements cannot clear newer edits. A reload waits for a previously queued write on that map.
- `map-editor.html` integrates transition input gating, map-specific stashed draft, strict map read, generation-fenced async import, explicit captured save ID, ordered acknowledgements, and forced base rebuild on actual region change. Failed reads preserve the old committed file; partial scene apply errors fail closed. Loading/saving behavior otherwise uses the existing storage and endpoint.
- Five focused deterministic tests cover A→B→C slow-read ordering, save prevention, wrong/failing read/cancellation, queued save order and failure recovery, return/reload during write and partial render failure. `node --test game3d/editor-map-session.test.js` and extracted inline-module syntax check passed. No real island file was saved, no browser playtest. Multi-tab or multi-editor concurrent writes still require a server-side revision/ETag compare-and-swap; this fix serializes each editor session, not other machines.

## Further validated findings to address

- **P1:** `shared/island-math.js` roadHeight scans all bridge spans/joints for each height/land sample: Vice Key 951 spans, Rust Harbor 2,548. An in-memory conservative 24m cell index with exact narrow-phase produced identical results in 20k points per map (10 maps), average candidate spans 11.0 / 8.7 (Vice Key / Rust Harbor), 56.86→10.09 ms and 154.00→5.84 ms respectively. These are single Node microbenchmarks, not actual gameplay FPS.
- **P1:** Map editor grading and label projection create fresh partial map wrappers each redraw, bypassing the bridge profile WeakMap. 40-call measured averages on real maps: VP1 8.05ms fresh vs .142ms stable (including initial build); Rust Harbor 9.14 vs .143ms; Mangrove 1.14 vs .027ms. Cache must invalidate on in-place edits, not only object identity.
- **P1:** Ordinary DrivableVehicle disposal omits deformation controller and HD closeup replacement can leave hood/door attached to stale group or scene. Repeated road rebuilds discard owned road geometry, and parked-car interest churn discards light-rig geometry/materials without freeing them. Avoid disposing shared assets.
- **P1:** Named NPC tag Map retains old anchors when a mission/cinematic rebuilds or removes a body. Recreated NPCs never receive a new tag if map already contains its ID.
- **P2:** Main HUD updates fixed/unchanged DOM text and CSS every animation frame, and mobile prompts repeat unchanged text/ARIA. Extract cohesive renderer helpers and compare values before writing; no frame rate claim.

## Phase 2 — exact spatial road sampling and editor frame cache (fixed)

Extracted `shared/road-height-index.js`: conservative 24m static buckets of road spans, only for maps with at least 96 spans. Miter extension, sideways extents, epsilon and roundoff cushion are part of the candidate box; original exact narrow phase and the -1 off-road sentinel stay unchanged. Joint polygons still receive the full exact convex scan. Pathological coordinate/count bounds fall back to the original linear scan rather than allocate unbounded storage. The index is weakly cached once per immutable profile, not rebuilt for every query.

Regression: 177,457 broad, road-near, raised seam, curb, cap/edge points across all ten authored maps, 354,914 exact-equality assertions comparing indexed and linear narrow phases plus public bridge-height API. No mismatches. Separate bounded-candidate and invalid-span fallback checks. Final-code local Node 24 CPU benchmark, warmed 5 rounds × 20,000 query points per map; median times:

| Map | Full spans | Mean candidate spans | Index build | Linear query loop | Indexed query loop |
| --- | ---: | ---: | ---: | ---: | ---: |
| Vice Key | 951 | 11.0 | 1.45ms | 154.92ms | 6.93ms |
| Rust Harbor | 2,548 | 8.6 | 2.90ms | 386.40ms | 5.05ms |
| Mangrove Bay | 219 | 10.1 | 0.11ms | 35.33ms | 3.98ms |

These are **only** local CPU microbenchmarks of the narrow-phase query, not full game frame/load measurements or GPU FPS.

Extracted `game3d/editor-height-sampling.js`: one stable map view and lazily-cached exact pavement test through camera navigation/hover, road/terrain live rebuild, grade sampling and object placement. It invalidates on same-reference coastline/road mutation or new map/terrain/roads identity. Reusing the map avoids rebuilding the bridge profile from scratch every label/placement/grade query. Grade-cache entries now key the view revision as well as the original terrain, roads, pose and foundation checks; stationary cars can reuse safe sampled grade as long as the scene geometry is unchanged. Focused test exercises 50 repeated samples and in-place raised bridge/coastline changes; no stale profile, no map file edits.

Eight targeted Node tests across map session, road index and editor height sampling; inline module syntax/diff checks passed. Visual terrain/road editor feel still needs the user's manual review.

## Phase 3 — vehicle and NPC render lifetime (fixed)

- Ordinary drivable vehicles and HD closeup model swaps now explicitly dispose their deformation controller, detached hood and engine bay; model-owned doors are put back under their owner before its normal teardown. Disposal is idempotent. Actual vehicle health is unchanged; cosmetic deformation resets on HD mesh swap rather than retaining detached geometry in the scene.
- Vehicle lighting rigs allocate only inside the existing 85m visible range or for the active car. Rig removal now releases its private geometry, materials and siren exactly once, skips shared sprite geometry/texture resources, and removes the stale ownership callback. Car/model teardown invokes the same path before disposing its own mesh.
- Named NPC nameplates reconcile actor ID **and** current mesh identity; removed/rebuilt mission or cinematic actors lose the obsolete tag and re-acquire a correctly anchored one when present. Hidden or detached ancestors do not render stale tags.
- Five deterministic Bun tests using bundled Three and draw-free canvas stand-ins: `server/test/vehicle-visual-lifecycle.test.js`, `server/test/named-npc-tags.test.js` (53 assertions); syntax/diff checks clean. No browser/GPU performance claim.

## Phase 4 — road rebuild resource ownership (fixed)

Every in-editor road drag/rebuild used to remove the road and utility groups without disposing their generated mesh buffers (only planter instance data was freed). New idempotent road-layer disposal releases privately owned generated geometry and lamp materials; globally shared median foliage geometry/materials, power-wire geometry, generic road materials, and planter variant assets remain valid for the next build. Used on both road rebuild and island switch. The synthetic divided parkway fixture exercises two builds, repeated disposal, scene detachment and shared asset survival with 333 assertions on real Three resources (`server/test/road-visual-lifecycle.test.js`). No island data writes. Whole-island terrain/ocean/texture ownership remains a separate broader audit: this fix intentionally limits itself to road layers.

## Phase 5 — explicit imported-map region guard (fixed)

Coordinated with the data/schema review: canonical imports and every explicit regionId/mapId now must match the actively committed island. Unscoped legacy V1 exports can still be imported into the chosen island. Validation runs before confirmation/apply, and normalized identity is checked a second time. A conflicting alias, cross-island canonical or legacy export, prototype name, and unscoped non-legacy payload all fail before applying. Six editor session tests pass, including actual schema validation with canonical and legacy fixtures; syntax/diff checks clean.

## Phase 6 — exact gameplay-only static collider broad phase (fixed)

Client driving prediction/reconciliation and walking checked the *entire* static world collider array on every substep, although the server already used short spatial queries. New `shared/static-collider-index.js` opts in the immutable gameplay world array only. Mutable editor, server short arrays and other unregistered collections remain linear. 16m cells conservatively expand candidate bounds by up to 4m query radius, rotated player-body reach and platform reach. Oversize/malformed geometry, small collections, and unsupported radii fail back to the previous linear loop. A length change (e.g. boot-time lamp append) rebuilds lazily; same-length mutation explicitly re-registers. Candidate index order equals original array order, and the car's sequential push-out re-queries the new cell at each next index, never skipping later contacts or revisiting earlier ones.

Two focused Node tests: all ten authored normalized maps, 30,000 exact point comparisons and 60,000 trajectory substeps each comparing complete result and state objects (444 colliding steps); a specific overlapping rotated-wing/pole/cell-boundary fixture plus append/invalidation/fallback checks. Five maps had 64+ colliders and actually used the cache, five used original linear fallback. No change to physics constants, server behavior or collision narrow phase. No map writes.

Local CPU-only benchmark, 20,000 mixed near-obstacle and broad points, warm-up and 5 rounds median. Point loop performs one vehicle and one player narrow-phase clear-space query per point (terrain/water bypassed for this benchmark); full step loop executes normal 16ms car physics including terrain. Fixture arrays are from real authored-map static layout, not GPU render collections.

| Map | Colliders | Mean candidates | Build | Point loop linear / indexed | Car step linear / indexed |
| --- | ---: | ---: | ---: | ---: | ---: |
| Vice Key | 256 | 5.49 | .55ms | 376.21 / 12.67ms | 1121.97 / 899.00ms |
| Rust Harbor | 698 | 3.61 | 1.08ms | 1128.27 / 10.44ms | 2299.18 / 1347.39ms |
| Mangrove Bay | 92 | 2.87 | .12ms | 171.97 / 8.98ms | 1045.88 / 927.62ms |

Reproduce with `node scripts/benchmark-static-colliders.mjs`. Not actual gameplay FPS, GPU, startup or server timing. Narrow-phase order and state are checked independently in `node --test shared/static-collider-index.test.js`.

## Phase 7 — conservative offshore fragment shortcut (fixed)

Vice Key's water shader previously walked all 1,024 packed shoreline edges per custom-coast fragment, even far offshore where every shore-dependent color/foam/AO/tint term is saturated. Mangrove Bay has 650 and Rust Harbor 164 edges. The new guard builds the full AABB from the **same Float32 edge data uploaded to the GPU**, including holes and all detached islets. It expands by 96.1m: the largest shader threshold is 95m and wave modulation can subtract at most .7m (motion preview max 95m, wetland tint and foam/AO saturate sooner). If any coordinate lies strictly beyond the expanded bound, return a saturated distance of 96m; otherwise run the original exact edge/parity loop. Live coast changes rebuild bounds, malformed/empty/over-capacity inputs disable the shortcut. No change to waves, terrain, near-shore geometry/color, or physics.

Two focused Bun tests with actual WaterSystem uniforms and CPU reference to GLSL's original full edge loop: 10 authored maps, 131,350 mixed ocean/shore-edge samples, 227,946 assertions. Every skipped query had actual distance >96m and matched the clamped reference. Checked detached islets/holes, live edits, empty/analytical coast and invalid data.

On a **synthetic uniformly spaced 10,201-point square** (the 2400m ocean plane, 24m spacing; not the camera's projected pixels), the bound would avoid 9,081/10,201 edge loops in Vice Key (89.02%, 9,298,944 edge iterations), 8,437/10,201 Rust Harbor (82.71%), and 9,865/10,201 Mangrove Bay (96.71%). These are arithmetic work estimates, not GPU measurements, FPS, visual/browser shader compilation or actual pixel distribution. Near-coast full-scan GPU cost remains a future profiling target, especially VP1's 640-edge main landmass. A more invasive distance texture or edge grid should be profiled and visually validated before replacing the existing shader.

## Phase 8 — editor island/terrain/texture lifetime (fixed)

Beyond road-layer ownership, switching islands previously detached terrain/ocean without freeing their generated GPU geometry, private materials, procedural textures or beach/tide/turf masks. Rebuilding a graded cap could also lose the separately retained original-grass geometry after a cut. The editor now disposes the whole old island through one idempotent ownership path (not the editable world/buildings), first releasing road layers, then remaining island meshes/materials, private texture instances, beach and ocean objects. Harbor/boardwalk global finish textures remain shared; road foliage/wire/planter resources stay protected by the road-layer disposer. Terrain rebuild separately releases a detached original cap; regular gameplay no longer keeps the unneeded pre-cut cap. Synthetic real-Three regression covers grass cut, chunk preview, rebuild, switch and repeated teardown, water edge texture and both beach masks, next-island shared finish preservation (19 assertions); syntax/diff checks clean. No saved map changes.

## Phase 9 — exact gameplay coastline CPU broad phase (fixed)

The CPU's point-in-polygon/clearance checks also inspected entire coastline rings, repeatedly during driving, walking, yacht hull and terrain-height queries. Client gameplay construction explicitly registers immutable rings (main coast, holes, detached islets); the editor and server remain unregistered and follow the original loops. 8m Z-span ray buckets include every edge that might cross the original horizontal ray; 16m padded margin cells include every segment that could lie within up to 4m. Both use the unchanged ray formula and exact segment projection/sqrt comparison; the public exact distance function remains untouched. Tiny rings, invalid/oversized data, larger margins and unregistered/mutated editor arrays use original linear math. Re-register on same-length replacement; length change rebuilds lazily.

Two focused tests passed across all ten actual maps: 23 indexed rings, 28,383 exact sampled terrain/land/ramp points (all edges including tangencies on both sides, hole/islet rings, roads/ramps, broad coordinates), 51,200 full walking, economy-car, speedboat and yacht substeps with equal result/state objects (420 colliding steps). No mismatch. The additional registration test checks conservative candidate behavior, explicit invalidation after in-place replacement, and unregistered mutable editor behavior.

`node scripts/benchmark-coastline-index.mjs`: 10,000 mixed terrain points / normal car / yacht physics steps, five warmed round medians, both variants already use the static-collider index. The main-ring counts below refer to normalized map polygons; they exclude other rings.

| Map | Main ring edges | Mean ray / margin candidates | Index build | Terrain query loop linear / indexed | Car step linear / indexed | Yacht step linear / indexed |
| --- | ---: | ---: | ---: | ---: | ---: | ---: |
| Vice Key | 627 | 28.21 / 6.34 | 1.19ms | 723.83 / 521.17ms | 586.71 / 500.02ms | 2564.83 / 2254.14ms |
| Rust Harbor | 54 | 2.49 / .41 | .36ms | 823.70 / 770.07ms | 780.95 / 755.66ms | 2538.86 / 2445.98ms |
| Mangrove Bay | 209 | 12.20 / 4.48 | .15ms | 566.87 / 576.17ms | 569.58 / 560.69ms | 3300.73 / 3092.91ms |

These are CPU-only microbenchmarks, not real frame/GPU/server performance. The improvement is strongest on VP1; Mangrove's terrain-only loop was approximately 1.6% slower in this run, while full yacht steps were faster. Never infer FPS from these timings.

## Phase 10 — stationary remote vehicle mesh correction (fixed)

The snapshot interpolator could update a parked/coasting/wrecked vehicle's heading or crushed/repaired body shape without ever calling its visual transform, because the frame loop only recognized translation, altitude, fall or bounce changes. The visual condition now compares XZ and yaw with the **last actually rendered mesh**, so sub-threshold interpolation cannot accumulate invisible drift, and recognizes body crush/repair state. A truly unchanged parked vehicle keeps the existing cheap path. Local prediction, network state and physics remain unchanged. Two draw-free tests with WorldVehiclesManager and real Three groups: parked/coasting/wrecked yaw, crush/restore, accumulated sub-threshold interpolation and no local-player duplication (22 assertions).

## Phase 11 — exact shared-buffer terrain frustum prototype (opt-in only)

User's remembered ~3.3m triangles concern describes a broader scene than the main land cap: the actual VP1 cap here is 70,035 triangles and Rust Harbor 79,634. Added a **local offline debug-only** option `?offline=1&debug=1&terrainChunks=1`. Default gameplay and production rendering do NOT enable it until real GPU/manual profiling. Eligible opaque indexed large caps (>=30k triangles) can be split by 96m centroid cells. Each whole original triangle remains unchanged in winding and vertex attributes; the one reordered typed index BufferAttribute and all position/normal/UV/color attributes are shared by source and cells. Cells use disjoint draw ranges and conservative bounds of actual vertices. No vertex/triangle simplification, extra full-size GPU buffers or texture/material changes. Static batching explicitly excludes cells to avoid copying complete shared attributes. Overview switches back to the original cap's single draw (same shared index), editor mode unchanged.

Two deterministic partition tests + two actual island lifecycle/option tests passed (295,103 assertions): exact triangle multiset/winding, index/draw-range partition, per-vertex bounds, shared attribute object identity, shadow flags, unchanged unsupported variants, static batch exemption, frustum submission, explicit opt-in, overview fallback and once-per-geometry disposal. Actual generated-map offline benchmark independently compares every original triangle tuple in its cell's original order and every vertex's sphere inclusion. Persistent unique geometry buffer bytes unchanged (VP1 1.48MiB, Rust Harbor 2.15MiB); temporary permutation index size equals original index size.

`node scripts/benchmark-terrain-chunks.mjs`: 12 configured 18° drive camera poses per map, native color far=500m, normal far=84m. 96m selected for lower useful draw overhead than 64m; 128m reduces draws further but submits more triangles. CPU sphere-frustum census (not actual GPU results):

| Map/cell | Color mean triangles / draws | Normal mean triangles / draws | CPU partition time |
| --- | ---: | ---: | ---: |
| VP1 no chunks | 70,035 / 1 | 70,035 / 1 | — |
| VP1 64m | 33,763 / 13.1 | 21,089 / 7.4 | 21.73ms |
| VP1 96m (opt-in) | 39,458 / 6.8 | 28,604 / 4.4 | 28.76ms |
| VP1 128m | 41,565 / 5.3 | 32,208 / 3.6 | 21.70ms |
| Rust no chunks | 79,634 / 1 | 79,634 / 1 | — |
| Rust 64m | 34,619 / 22.9 | 18,459 / 10.2 | 27.69ms |
| Rust 96m (opt-in) | 39,556 / 13.7 | 27,133 / 7.3 | 27.56ms |
| Rust 128m | 46,592 / 9.8 | 33,982 / 5.6 | 31.49ms |

Some horizon-facing color poses see almost the full cap and would pay additional draw calls. Overview chunk totals equal the original; actual integration renders just the original cap in overview. Land caps receive but don't cast shadows, and the native sign pass is unaffected. This is why it remains an opt-in prototype, not a claim of FPS gains or an unconditional production change.

## Phase 12 — real geometry-centered static batches (fixed, enabled by default)

The real authored-scene census found the largest avoidable static submission hotspot was NOT the land cap. VP1 contains 1,206,565 visible static triangles before/after gameplay batching, with RoadNetwork alone 255,200; Rust Harbor contains 2,267,706 static triangles, roads 769,968. The old intended spatial batch key used the **mesh transform origin**. Procedural road-strip vertices are already positioned in world coordinates with transform origins near 0, so most same-material road pieces from the whole island merged into one huge frustum bound and were submitted even when the camera looked at a small opposite corner.

The corrected static batching key uses actual bounding-box center transformed to world XZ for ordinary opaque/depth-tested/default-shader materials. Large pieces (>2 cells across) retain their own geometry bounds instead of pulling small local pieces into a large batch. Nonstandard opacity/depth/stencil/blending/alpha/custom-shader semantics retain the original 24m origin grouping, transparent meshes remain untouched. After comparing 24/48/64m center cells, 48m is the measured balanced default (24m saved slightly more triangles with many more draw groups; 64m saved less). Same exact source positions, winding, normals, UVs, colors, material/visibility/LOD/shadow flags, total triangle count; no model/quality/physics change. Local offline debug rollback: `?offline=1&debug=1&citySpatialCenters=0` selects previous 24m origin grouping without changing stored settings.

Two focused real-Three tests (21 assertions) compare full world-space position/normal/UV/color triangle tuples including mixed paint against original and legacy batching, assert reduced near-frustum submission, long outlier/LOD preservation, exact owned merged geometry disposal and unchanged nonstandard/transparent material behavior.

`scripts/benchmark-static-scene-census.mjs` builds actual normalized maps with procedural mesh builders and runtime static/foliage batching/distance rules, deterministic random cosmetic seed, draw-free Canvas/Path2D/image stubs (no artwork fetching or rendering). It counts mesh/group/instance triangle submissions using Three's actual frustum sphere predicate, normal camera far=84m, color far=500m, representative daylight shadow bounds, and native sign layer. Four drive, top and horizon poses per map. It is a **static CPU submission census**: no dynamic vehicles/NPCs, post effects, projected pixels, texture quality, actual GPU timing or FPS. Transparent multipass GPU cost is not estimated.

| Map | Total static triangles (both) | All-visible drawn groups old→new | Unique submitted geometry buffer bytes old→new | Avg combined static pass triangles (six poses) | Avg combined draw groups |
| --- | ---: | ---: | ---: | ---: | ---: |
| VP1 | 1,206,565 | 4,762→4,919 | 60.17→59.01MiB | 1,034,107→685,068 (-33.8%) | 1,829→1,926 (+5.3%) |
| Rust Harbor | 2,267,706 | 6,857→7,497 | 140.72→136.84MiB | 2,025,294→763,903 (-62.3%) | 439→620 (+41.2%, +181) |

Selected actual poses (old→new triangles / draw groups):
- VP1 (172.6,65.94) drive: 1,096,507→818,875 / 2,231→2,372; (72,55) drive 823,776→349,640 / 850→861; top 943,196→557,060 / 1,321→1,384; horizon 1,117,259→831,399 / 2,355→2,500.
- Rust (0,0) drive: 2,015,980→781,488 / 405→587; (-181,32) drive 2,090,340→972,816 / 833→1,192; (210,60) drive 2,009,290→631,690 / 356→444; top 2,045,302→690,390 / 331→434; horizon 2,016,124→765,868 / 431→607.

All six tested pose totals improved in triangle submission (~25–58% VP1, ~53–69% Rust Harbor). Extra draw groups are real tradeoff, especially Rust Harbor and all-visible overview, where there is no triangle saving. GPU frame timing must still be measured on the target device. Reproducible baseline/candidate commands:

`CENSUS_SPATIAL_CENTERS=0 CENSUS_SPATIAL_CELL=24 node scripts/benchmark-static-scene-census.mjs vice-key-1`

`CENSUS_SPATIAL_CENTERS=1 CENSUS_SPATIAL_CELL=48 node scripts/benchmark-static-scene-census.mjs vice-key-1`

Replace region with `rust-harbor-3`. Manual GPU comparison can use the existing offline `scripts/city-render-benchmark.mjs` with baseline query `citySpatialCenters=0` and candidate default, same camera, draw distance, hour and quality. No browser benchmark was run.

## Phase 13 — eliminate repeated immutable startup road layout and index coast before cap generation (fixed)

Gameplay had already gained the exact coastline broad phase, but registered it only after terrain tessellation. The final runtime map now opts in before island construction; world construction preserves the existing cache. The same immutable client map now registers a road-layout cache: terrain road build, ground resolution, lamp spots, and minimap/route graph share the exact sampled roads/junctions/pole lines instead of resampling/recomputing. Explicit registration resets on runtime map replacement, authored reference/array-length changes also rebuild, and unregistered server/editor maps keep original behavior. Editor passes its existing mutable-mode flags. No new map data or authored geometry.

Two targeted Node tests pass: all ten normalized maps' layouts/lamps/pole colliders equal uncached output, cached object identity is reused and client mission graph does not mutate it; mutable editor inputs stay fresh, registered length/reference replacement and explicit same-length edit invalidation tested. The benchmark additionally compares **every byte** of actual generated VP1/Rust terrain cap positions, normals, UVs, color attributes and index arrays with/without early coastline registration, all equal.

`node scripts/benchmark-road-layout-cache.mjs`, local CPU:
| Map | Repeated uncached layout median | First cache computation | Subsequent cache hit median | Actual terrain-cap original / indexed median |
| --- | ---: | ---: | ---: | ---: |
| VP1 | 24.169ms | 69.459ms | .00014ms | 1580.83 / 569.09ms |
| Rust Harbor | 79.003ms | 105.73ms | .00018ms | 244.96 / 173.37ms |
| Mangrove Bay | 3.632ms | 7.489ms | .00017ms | no graded cap |

First computation was cold and includes other first-use caches; no saving claimed there. Repeated layout timings are 5 warmed rounds, per-hit median across 1000 identity-checked calls. Cap timings are 3 rounds on freshly normalized maps, 70,035 and 79,634 triangles exactly, before/after bytes identical. VP1 isolated terrain build saves ~1 second in this environment. This is **not** a measured complete page load or real FPS gain. Main startup graph integration can measure actual browser startup separately if requested.

## Phase 14 — bounded heart material reuse and seat transform traversal (fixed)

Extracted the NPC's floating-heart renderer into `game3d/npc-heart-particles.js`. Only inactive materials are pooled (up to 32), not the live particle count. Each spawn still creates a fresh Sprite identity (transparent ordering/insertion remains normal) on Three's shared sprite geometry, with identical texture/palette, distribution of offsets/sway, pop/opacity curves, 1.35s lifetime and world-space motion. Material color/opacity reset on reuse; expiration removes the Sprite and returns/disposes its material; renderer clear releases all retained/active materials, texture remains reusable as before until disposal. No arbitrary heart visibility reduction.

Both visible rider and companion boarding seat transforms previously forced a full vehicle descendant matrix walk, followed immediately by localToWorld (which already updates the required ancestor chain). Removed the redundant broad traversal; reused the NPC rider scratch point and added a separate boarding-point scratch so overlapping seat/boarding state cannot overwrite the seated point. Positions/orientations and vehicle physics untouched.

Three focused real-Three tests passed (892 assertions): exact color/position/scale/sway/fade/lifetime/reuse ordering; a 13-worker deterministic crowd (1,300 emissions, all 52 concurrently visible hearts retained, 65 material allocations instead of one per spawn = 95% fewer, all materials freed exactly once, inactive bound enforced); 150 dirty parent/root/body transform variations with exact seat vectors/heading/pitch/roll and zero unrelated descendant updates. No browser.

`node scripts/benchmark-seat-transforms.mjs`, actual procedural vehicle rigs, 20,000 seat queries, warmed five-round CPU medians: sportBike (17 nodes) 13.120→3.631ms; speedboat (26) 18.785→3.874ms; Pier Pressure yacht (18) 14.037→3.871ms, sums exactly equal. This is a small per-query CPU optimization, not an FPS claim.

## Phase 15 — batch known static small ground foliage (fixed)

The real VP1 census found 228 authored `shrubPot` draw groups after ordinary static batching. Extended the existing, already tested foliage instance/seeded-cell batching only to known static placements: grass tier, generated `foliage-shrub-*` roots, and exact non-deleted authored `shrubPot` IDs (not display names). Source must be a current child of the static world root and not marked movable/deleted; unrelated props, detached islet parents, animated/custom-shader/transparent or otherwise unsupported material/geometry keep their original path. Existing batchers preserve transforms, color variation, shadow flags and individual distance visibility via root callbacks; no model detail, physics/colliders or visible range changes. Fewer than three matching roots skips the extra matrix walks entirely. Default enabled; local offline debug rollback `?offline=1&debug=1&cityGroundFoliage=0`.

Draw-free real-Three test using actual grass/bush/potted shrub builders (28 assertions): exact triangle count before/after, individual distance tiers/overview restores, unrelated and movable roots unchanged, transparent/custom shader excluded, root identity and safe idempotent disposal. Rust Harbor has no authored pots and no default generated small ground shrubs/tufts, so the extra path is empty there.

Actual seeded VP1 offline static scene census (same geometry-centered batching, compare `CENSUS_SMALL_GROUND=0/1 CENSUS_SPATIAL_CENTERS=1 CENSUS_SPATIAL_CELL=48 node scripts/benchmark-static-scene-census.mjs vice-key-1`):
- Total static triangles remained 1,206,565 exactly; all-visible mesh/material draw groups 4,919→4,811 (-108); unique submitted geometry buffers 59.01→58.86MiB.
- Six drive/top/horizon views saved 17–68 combined color/normal/shadow/sign draw groups apiece (mean 29.3, about 1.5%). Conservative cell-level frustum submission included 96–672 additional triangles in those views (mean +448, under 0.12%). Distance culling per placement is exact, and no visual quality change; actual GPU draw overhead still not measured.
- This is a modest draw-call optimization using existing material/visibility machinery, not a claim of real FPS improvement. No browser or GPU benchmark.

## Phase 16 — reuse unchanged static road-vehicle ground poses (fixed)

World gameplay vehicles opt into a one-pose memo for exact ground elevation and four grade samples only on immutable graded terrain. Position, yaw (when graded), base offset and map/terrain/edit/road/object identity changes invalidate the pose; moving positions still compute original values. Water/air vehicle paths, editor/standalone renderers, sinking state, bounce, body crush, animation and physics unchanged. Two targeted real-Three tests, 621 assertions, compare original/cached transformations under actual VP1/Rust/Mangrove paths and map replacements.

`node scripts/benchmark-vehicle-ground-pose.mjs`, five warmed isolated 5,000 visual-sync samples (CPU only, outputs exactly equal):
| Map | Idle original / memo | Duplicate poses | All moving |
| --- | ---: | ---: | ---: |
| VP1 | 78.468 / 9.677ms | 80.140 / 27.769ms | 77.590 / 76.279ms |
| Rust Harbor | 19.742 / .711ms | 18.832 / 5.365ms | 18.449 / 18.861ms |
| Mangrove Bay (ungraded bypass) | 1.333 / 1.594ms | .854 / .792ms | .741 / .719ms |

Runtime FPS is not established. Work saved depends on repeated poses in actual traffic/parking.

## Phase 17 — exact zero-height shortcut on immutable sparse sculpt terrain (fixed)

Vice Key has sparse sculpt edits but no base elevation/flatten zones. For immutable registered gameplay terrain only, sample the edit first. Nonpositive, signed-zero and NaN deltas always return the original +0 on either land or water when no base zones exist, so skip land-ring membership in that case. Every positive delta still uses original full land membership and shore-distance cap; water/land classification itself is unchanged. No edit value, geometry detail, shoreline or server/editor query behavior is changed. Coast registration supports disabling only this optimization for controlled measurement; mutable editor maps do not opt in.

Two focused deterministic Node tests: 31,623 authored ring/shore/ramp/edit points across VP1/Rust/Mangrove, six exact ground/water/ramp comparisons each, 7,680 complete walk, road-car and boat steps; synthetic outer/holes/islet dense samples include negative, positive, NaN/infinite and signed-zero values. Unregistered mutable edit replacement stays live. Actual generated cap index and every attribute byte equal in three rounds.

`node scripts/benchmark-sparse-terrain.mjs` (same registered coast indices both paths, CPU medians only):
| Map | Mixed authored landHeight queries old / fast | Generated terrain cap old / fast |
| --- | ---: | ---: |
| VP1 (20k; 1,506 positive) | 45.915 / 3.191ms | 616.99 / 333.45ms (70,035 triangles) |
| Rust Harbor (18k; 4,645 positive) | 6.946 / 6.929ms | 204.03 / 205.44ms (79,634) |
| Mangrove Bay (18k; ungraded) | 1.158 / 1.128ms | n/a |

This is about 14.4× for this VP1 isolated height-query distribution and an extra 283.5ms less isolated cap build time; no measured total loading time or game FPS.

## Phase 18 — eliminate repeated immutable grade-presence enumeration (fixed)

The existing hasTerrainGrade check enumerated sparse height edit keys even when only the first key mattered. VP1 has 151 edited cells, so this was repeated work for every landHeight, surface pose and vehicle sync. Only explicitly registered immutable client terrains memoize edit presence, with replacement object references observed and registration reset; base elevation/flatten presence checks stay live and editor/server never cache. Existing enumeration semantics preserved (including zero-valued/inherited keys). No height/geometry/physics changes.

Two focused Node tests pass: reference replacement, re-registration, ordinary editor edits, base zones, signed/zero-value edit presence and 8,775 dense/random authored points across ten maps. Actual cap attribute and index bytes also exactly equal.

`node scripts/benchmark-static-grade-presence.mjs`, CPU-only medians, identical prior sparse/shore acceleration both paths:
| Map | 500k grade checks original / memo | Mixed landHeight (VP1 20k, others 18k) | Terrain cap |
| --- | ---: | ---: | ---: |
| VP1 | 861.060 / 4.116ms | 37.668 / 2.913ms | 293.42 / 267.08ms |
| Rust Harbor | 3.051 / 3.160ms | 7.402 / 7.355ms | 203.17 / 207.84ms |
| Mangrove Bay | 5.564 / 5.663ms | .847 / .637ms | n/a |

The large grade-query ratio is a deliberately isolated tight loop, not actual game FPS; other maps without sparse edits bypass the expensive operation already.

## Phase 19 — skip provably flat curvature checks in sparse terrain cap construction (fixed)

VP1's fine curvature refinement still ran three cache-key/height lookups per candidate edge even on the overwhelming flat area. For explicitly registered immutable sculpt-only terrain, construct a conservative AABB covering *all* bilinear edit samples (one cell beyond outer authored lattice keys, plus .01m beyond the original five-decimal cache aliases). If both endpoints are beyond the same edge of this box, the midpoint is too, so all three original samples are exactly +0 and the curvature test cannot split the triangle. Original test kept for all uncertain edges and every other map/brush preview. This only skips unnecessary analysis, not triangles or visual quality.

Focused deterministic test verifies 61,288 outside-support points, signed +0, boundary rounding and unregistered/empty/malformed/base-zone fallback. Actual VP1 and Rust cap indices and every vertex attribute byte match before and after in five separate cap builds. Synthetic mixed positive/negative edits plus a hole also match every byte (3,136 triangles).

`node scripts/benchmark-sparse-cap-edges.mjs`, same prior coastline/sparse-height/grade-presence caches both paths:
- VP1 70,035 triangles, 273.30→80.93ms median isolated CPU build.
- Rust Harbor 79,634 triangles, 168.16→168.90ms (non-VP1 unchanged).
- Synthetic positive/negative/holes fixture exact identical output.

No measured complete loading time or FPS.

## Phase 20 — release explicitly private procedural building textures in editor (fixed)

Editor previews and default-/added-building records could discard the procedural builder's dispose handle. Their unique canvas textures stayed allocated in Three's GPU resource cache after preview replacement or island reload. The procedural generator already declares its private texture list. Track only that list by its owning root (not cloned userData); release it once after record/root retirement or ghost removal, and when a freshly created asset is declined due to duplicate record ID. Existing full builder disposal delegates to the same idempotent texture path. Default source clones are not owners, so their removal does not release source textures; default originals remain alive until the entire old world is retired. Global shared sign/prop/foliage textures and indiscriminate mesh geometry/material disposal are intentionally not touched.

Three focused real-Three tests (3,171 assertions): two copies of every house palette definition (640 roots) release 884 declared textures exactly once; no released texture is referenced across independent roots; ghost swap preserves a different instance's textures and full dispose is idempotent for textures; generated legacy Vice Key base world fixture (591 roots, in-memory map only) keeps shared default clone textures until full world removal, releases 102 declared textures once. Module syntax and diff checks passed. No browser, texture GPU-byte measurement or FPS claim. Other undeclared resource ownership is not implied by this narrow fix.

## Phase 21 — keep crushed/repair state across vehicle visual LOD (fixed)

The ordinary vehicle body compressed to .45 scale for crush, while HD/customized closeups copied only suspension position and rotation. That made the vehicle visually uncrush when swapping to detailed LOD. Store each closeup model's original body Y scale and derive its Y scale from the same vehicle crush state every update; repairs restore original body scale, no cumulative multiply, no model detail/handling/physics changes. Existing suspension/wheels/doors unchanged.

Focus real-Three lifecycle fixture: five tests / 57 assertions, including stock and customized HD, crushed at entry, repeated frames, repair, remove and rebuild LOD. No browser.

## Phase 22 — isolate and defer editor zoning overlay, exact grid sample reuse (fixed)

The >9,300-line editor embedded district label anchoring and zoning geometry sampling. Moved these independent routines into `game3d/editor-zone-overlay.js` (68 old inline lines removed, editor retains UI event wiring). A hidden zoning overlay previously generated every mesh and sampled terrain during ordinary map loading; entering zone mode could rebuild twice. Hidden overlay now releases its old transient geometry and allocates/samples nothing; one rebuild on entry. Also corrected island-change ordering: old code called rebuild before replacing currentTerrain, so the new island's zone overlay could be placed on the previous island's coast/grade while active.

For visible zoning meshes, compute the grade subdivision count once and sample each grid corner once per cell during the synchronous build, then emit the original duplicate vertex/index order with identical height/color/opacity/material and render order. No persistent cache against mutable editor terrain; every rebuild samples fresh current terrain. Protected overrides and connected-district anchors unchanged.

Two focused real-Three tests / 887 assertions: protected/diagonal label anchors, exact cell corner sample count, disposal exactly once, hidden no samples/meshes, fresh height samples when terrain changes. Actual original/extracted overlay index and vertex bytes equal for all three maps in three rounds. `node scripts/benchmark-editor-zone-overlay.mjs`, local CPU medians:
| Region | Triangles exact | Height calls old / new | Visible build old / new | Hidden build |
| --- | ---: | ---: | ---: | ---: |
| VP1 | 29,088 | 58,176 / 22,725 | 334.29 / 161.45ms | .012ms |
| Rust Harbor | 197,984 | 395,968 / 154,675 | 519.44 / 246.65ms | .067ms |
| Mangrove Bay | 818 | 1,636 / 1,636 | 1.99 / .62ms | .004ms |

These are isolated editor overlay costs, not browser startup or game FPS. No authored map changes. Module and script syntax/diff checks passed.

## Phase 23 — extract and accelerate exact road join endpoint/segment lookup (fixed)

Road join construction compared every endpoint to every other and every exposed-end query to every sampled segment. Moved the cohesive join logic out of island.js into `game3d/road-joins.js`. Build a local ordered segment grid expanded by the maximum original road join distance and a tiny conservative padding, then apply the exact old closest-point/road-width predicate. Same road/segment order; endpoint matching grid uses original .08m Euclidean threshold and returns ties in original insertion order, including three-way/degenerate cases. Invalid/oversized grids fall back to the linear path. No persistent editor or server indexing; every build recreates inputs; shared joinDistance exported as the same existing predicate.

Two focused real-Three tests compare complete authored layouts on all ten maps (135 road paths, 5,094 rows), every row, free end and neighbor identity/order exactly. Fixture covers .08 threshold and above, three-way ties, loops and zero-length segments, different widths/road types, negative/cell-boundary coordinates, same-reference road edits and oversized/invalid-grid fallback. No geometry, road handling or authored layout changes.

`node scripts/benchmark-road-joins.mjs`, five isolated CPU rounds with the same upstream road samples/bridge profiles (not total startup):
| Map | Road paths / rows | Old / indexed median |
| --- | ---: | ---: |
| VP1 | 29 / 951 | 4.63 / 1.08ms |
| Rust Harbor | 45 / 2,548 | 14.50 / 3.01ms |
| Mangrove Bay | 13 / 219 | .34 / .19ms |

Exact join rows and all metadata compared every round. No actual browser/FPS measurement.

## Phase 24 — exact ordered pavement broad phase for road surface/marking rebuild (fixed)

Every road span used to filter every sampled pavement segment before cutting intersections, stripes and unpaved approaches. A build-local conservative 16m cell index expands each existing pavement range by maximum querying road width, then runs the **same strict axis-aligned range checks**, same-road and joined-neighbor exclusions, in original segment order. Small/invalid/oversized query bounds retain exact fallback; index rebuilt for every road build/edit and does not affect physics, actual road layout or planter placement.

Two focused deterministic fixtures compare 25,376 ordered queries over all ten authored maps (5,094 segments), strict edge/cell/width boundaries, same-road/neighbor exclusions and mutable rebuild/fallback. Real procedural road and pole geometry fixture compares **every position/index/attribute byte, draw group, object transform/visibility, material state, instance matrix and pole collider** for VP1/Rust/Mangrove through complete repeated road rebuilds. Exact geometry count VP1 255,200 triangles, Rust 769,968, Mangrove 13,439.

`node --expose-gc scripts/benchmark-road-pavement-index.mjs`, CPU only. Controlled repeated A/B with alternated order and explicit GC **outside** timing, including index build:
| Map | Candidate pass old / indexed (12 rounds) | Whole road rebuild old / indexed (5 rounds) |
| --- | ---: | ---: |
| VP1 | 6.893 / 1.828ms | 192.30 / 168.03ms |
| Rust Harbor | 21.476 / 3.234ms | 1143.61 / 1019.36ms |
| Mangrove Bay | .160 / .157ms | 16.13 / 15.88ms |

Initial uncontrolled fixed-order 3-round whole rebuild was slower/noisier (VP1 221.05 / 227.29ms, Rust 1019.06 / 1095.33ms, Mangrove 16.13 / 11.96ms). Controlled timing and independent exact candidate pass support a real CPU saving on the large maps; complete runtime startup, GPU/FPS remain unmeasured. No browser. Default enabled with benchmark-only option to reproduce original linear path.

## Phase 25 — exact road drape sample memo only for expensive base-zone terrain (fixed)

Road strips contain duplicate world XZ samples on multiple box faces. For the synchronous road drape, memoize the exact height/lift per mesh by numeric XZ pair (signed-zero keys distinguished; NaN retains original propagation). Clear before each mesh and discard after the build; retain only empty per-mesh scratch buckets within a call. Preserve original vertex order, world/inverse transform math, normals recomputation and bounds, not quantizing coordinates or simplifying triangles. Other building/pad/editor drape callers unchanged. Enable for road builds with authored elevation/flatten base zones only, where the repeated height query is expensive; sparse-only VP1 retains the faster prior path, and ungraded maps bypass drape entirely.

Two focused real-Three fixtures compare exact geometry/index/normal bytes and bounding box/sphere with rotated/scaled child meshes, mutable repeated drapes, signed-zero and synthetic NaN lift behavior (564→218 sample calls). Actual procedural road/pole meshes and collider state compared byte-identically throughout five alternating controlled A/B rebuild rounds, GC outside timing. `node --expose-gc scripts/benchmark-road-drape-memo.mjs` forces both paths for comparison:
| Map | Height sample calls old / memo | Whole road rebuild old / memo median |
| --- | ---: | ---: |
| VP1 (not enabled) | 268,752 / 65,702 | 171.03 / 174.16ms |
| Rust Harbor (enabled) | 834,472 / 206,232 | 1032.70 / 705.33ms |
| Mangrove Bay (no drape) | 0 / 0 | 16.50 / 15.24ms |

Rust's measured CPU reduction is ~31.7% of this isolated full road rebuild, not game FPS or complete startup. The base-zone conditional avoids the slight VP1 overhead. No browser or GPU test.

## Phase 26 — native-resolution sign hierarchy pruning (investigated, deferred)

Native sign pass uses the same scene on layer 2 after color/normal/depth. A disposable proof-of-concept temporarily hid only finalized sign-free island roots during this pass, restored visibility in finally, and invalidated registration on nested topology changes. Two focused real-Three fixtures proved ordered layer-2 identity/visibility, hidden-root behavior, synthetic render failure restoration, participant/light/hook rejection and topology invalidation. Actual ten authored batched island roots contained zero layer-2 descendants; all 40 representative drive/overview views had exactly identical ordered visible sign object IDs. CPU-only traversal census:
- VP1 526 island nodes. Three drive views visited 4,033→3,586, 4,417→3,959, 4,421→3,975; overview 7,720→7,195. Simplified traversal saved about .013–.022ms per call.
- Rust Harbor 1,548 island nodes. Drive 3,702→2,487, 3,985→2,772, 3,674→2,453; overview 10,228→8,681. Simplified traversal saved ~.017–.019ms per drive call, .050ms overview.
- One-time registration .304ms VP1, .556ms Rust. Small maps negligible.

A stricter fallback check found three ordinary-layer water-contact ShaderMaterials on the island with custom material.onBeforeRender time-uniform callbacks (not layer-2 participants, but stricter safety excludes them). Actual WebGL renderer cost/FPS not measured, and the simplified traversal saving was too modest to justify special-case callback logic or persistent topology watchers. **Prototype removed; default and all actual render passes unchanged.** No browser.

## Phase 27 — bounded immutable NPC atlas texture sharing for large cohorts (fixed, allocation win)

Street NPC body batching created a new canvas texture for every model build even when ordered source paints were identical cached immutable presets. Mark only the NPC paint generator's original map/image/version/dimensions/color snapshots as eligible; changed source references/versions/color or other materials fall back to original private atlas. Cache exact ordered source IDs/versions/layout and color-management mode, never the preset name alone. Share only the atlas texture pixels; each NPC keeps its own independently mutable material, transforms, geometry, UVs and props. Per-renderer live leases are reference-counted, at most 24 inactive atlases LRU-retained, release all idle after renderer clear; active texture never evicted. Named actors, companions, articulated actors and non-string/custom inputs bypass sharing at creation. Exception-safe leases and idempotent release.

Default applies only after a renderer sees a snapshot of >=128 NPCs (sticky within that renderer across interest changes); small cohorts retain the old path. Local debug rollback `?offline=1&debug=1&cityNpcAtlasCache=0`. Existing NPC batch test plus four focused actual Three fixtures pass: all 68 authored presets atlas RGBA pixel buffers (deterministic tiny-canvas integer raster fixture, zero foreign image mocks), every UV/vertex/normal/index byte, independent actor materials/opacity, reference counting/LRU, changed source fallback, named/companion private path, automatic threshold and renderer clear.

`node --expose-gc scripts/benchmark-npc-atlas-cache.mjs`: actual seeded default population, warmed source paints, explicitly illustrative six despawn/re-entry waves (not observed live churn frequency), draw-free canvas mock; forced A/B five rounds:
| Map | Initial actors / eligible | Initial live atlas textures old / shared | Initial raw RGBA payload old / shared | Total atlas allocations across waves | Source drawImage calls | Mock CPU old / shared |
| --- | ---: | ---: | ---: | ---: | ---: | ---: |
| VP1 | 197 / 99 | 197 / 124 | 689,952 / 432,672 bytes | 591 / 322 | 4,548 / 2,443 | 234.30 / 233.91ms |
| Rust Harbor | 464 / 236 | 464 / 254 | 1,633,104 / 891,264 bytes | 1,392 / 712 | 10,800 / 5,455 | 534.17 / 542.48ms |
| Mangrove Bay (default off) | 64 / 32 | 64 / 55 | 221,184 / 189,744 bytes | 192 / 119 | 1,443 / 883 | 77.82 / 82.61ms |

This is a real texture/resource-count reduction, not a CPU speed claim: draw-free mock overhead is neutral/slightly slower. Actual native canvas, texture upload/GPU allocation, and FPS remain unmeasured. Large-cohort default only, small maps original. No browser.

## Phase 28 — aggressive render-only editor Fast object proxies (fixed; editor wiring separate)

At the user's updated direction prioritizing fast editor dragging/navigation over graphics fidelity, extend existing EditorMotionPreview with `proxyMode: "all" | "foliage" | "none"`. Fast all substitutes unselected buildings/cars/props/fences/piers/beach objects with colored local-bound instanced boxes and existing foliage canopies; selected/nested-selected originals, standalone flat pads, and actual embedded pad subtrees stay real. Parent transforms, object IDs, records, collision, selection raycasts, pad/parking/gizmo data unchanged. Proxy group is outside editableRoot, has no raycast, never serialized. Hide only real non-pad render subtrees during synchronous draw, restore only visibility states actually changed even on exception. Complex mesh ancestor of a pad conservatively keeps its actual object. Reuse respects selection, root/record/proxy mode, bounds invalidation and hidden layer changes. Detail bypasses proxies; prior foliage-only path remains.

Two focused real-Three tests prove original record identity, transforms, exact Float32 instance matrix, selected/pad/nested selection actual visibility, no proxy picking, exceptions and invalidation. `node scripts/benchmark-editor-fast-proxies.mjs` builds real authored world meshes with editor-like record-local batching (no gameplay city batching), not browser/UI. Two selected originals retained:
| Map | Object layer triangles Detail / Fast | Draw groups Detail / Fast | Close-camera triangles / draw groups Detail → Fast |
| --- | ---: | ---: | ---: |
| VP1 | 930,374 / 50,744 | 11,759 / 808 | 274,050 / 3,817 → 19,884 / 196 |
| Rust Harbor | 1,263,006 / 386,630 | 7,894 / 1,143 | 42,062 / 456 → 20,860 / 89 |
| Mangrove Bay | 283,197 / 15,006 | 2,829 / 279 | 252,980 / 2,595 → 14,906 / 277 |

Actual pad/flat graphics retained (substantial Rust lot geometry). Cold proxy builds ~56.8/45.27/11.16ms respectively; reused visibility mask .027/.042/.014ms per draw. CPU-only traversal+full matrix update simulation medians VP1 10.173→6.012ms, Rust12.095→10.151ms, Mangrove2.237→.947ms. Locked island still expensive (VP1 350,161 triangles/4,819 groups, Rust 1,036,496/15,207, Mangrove 24,169/828); road preview and editor-only render policy are separate work. No actual GPU/FPS measurement. No saved-map or gameplay visuals changed.

## Phase 29 — deferred road-node drag lifecycle and exact cancellation (fixed; editor callback wiring separate)

Road controller called full live-road change on every pointer move (>0.05m), rebuilding actual road/pole/planter meshes and sweeping foliage through intermediate transient positions. Optional `onRoadDragPreview`, `onRoadDragCommit`, `onRoadDragCancel` callbacks separate lightweight live edits from expensive final build. Current authored control point and snap ring change immediately; whole road overlay/section-path rebuild and selection refresh can coalesce via `flushRoadDragPreview()` once per RAF (pointerup flushes last update). Final changed point triggers one full-build callback then one existing history commit. No net change/cancel restores or retains exact start, discard preview without final build/history or intermediate foliage sweep. Pointer ID matched, capture actual road object identity so a same-ID map replacement cannot mutate/commit the wrong road. Tool/mode/selection switch cancels an existing drag; legacy callers with no preview callback keep their prior live-build behavior.

Focused deterministic drag fixtures: 20 rapid pointer moves → zero full builds/UI refreshes until one overlay flush → one final build before one history commit; mismatched pointer ignored, exact cancellation and return-to-origin, tool-switch cancel, replaced same-ID region road unchanged. Existing road editor selection/cut tests also pass. Main editor coordinator owns callback wiring, pointercancel/blur/Escape/map switch/undo integration and final authored map save lifecycle. No user map data writes or gameplay changes.

## Phase 30 — schematic editor roads and lightweight current-spline live preview (fixed; coordinator wiring separate)

The locked island road network stayed fully detailed during previous motion preview. Expose existing road build's sampled road/join/bridge data only for editor terrain builds, and add `EditorRoadPreview` with one colored merged mesh of actual sampled row widths/sidewalk spans/bridge heights and bridge joint polygons. Decorative lane marking/railings/lamps/planters omitted in Fast schematic; no saved roads, object transforms, collision or gameplay visuals changed. During the synchronous Fast draw hide only actual road rendering and restore in finally. Keep selected actual road groups outside active node drag; active drag shows the current live authored spline and exact overlay handles rather than stale detailed old road. Full Detail bypasses.

For live drag source, recompute the same sampled curves, bridge profiles and joined rows but skip detailed mesh/planter/pole/intersection build. Height/shore indices register a temporary copied terrain sampling snapshot, never mutable editor terrain. Three focused real-Three tests prove all authored live row/bridge metadata and schematic attribute/index bytes match equivalent settled-source geometry, exact width/raised station samples, selection, exceptions, map replacement and no editor source mutation.

`node --expose-gc scripts/benchmark-editor-road-preview.mjs`, actual authored unbatched editor roads, in-memory control node fixture only:
| Map | Detailed road triangles / draw groups | Fast schematic triangles / draw groups | Full road rebuild old / live schematic median |
| --- | ---: | ---: | ---: |
| VP1 | 244,736 / 4,354 | 5,996 / 1 | 1296.22 / 12.57ms |
| Rust Harbor | 769,968 / 13,674 | 9,802 / 1 | 764.59 / 38.33ms |
| Mangrove Bay | 13,439 / 643 | 1,428 / 1 | 21.30 / 3.31ms |

Initial settled schematic build VP1 5.70ms, Rust28.06ms, Mangrove.82ms. Selected-road detail path keeps actual selected road and one schematic for others. Every live schematic vertex/index/attribute byte matched the corresponding settled schematic after the full detailed rebuild in each round; this does not claim identical decorative road mesh (intended low quality). Old full rebuild timings exclude additional editor foliage/UI work, now deferred until final commit by coordinator. No browser/GPU/FPS measurement, no authored data written.

## Phase 31 — explicit editor-only flat water pass (fixed)

Existing motion water preview still computed the shoreline gradient per pixel (including edge-loop work near the coast). Add `WaterSystem.setEditorFlatPreview(bool)` independent uniform, initially false. Fast editor can return existing mid-water color immediately before shoreline/backwater/animation sampling; Detail restores the exact previous shader path. No ocean geometry, coast classification, water physics, actual gameplay default or saved terrain changes. Focused real-Three test verifies default-off, shader early return before shoreline call, independent motion/coastal-alpha/color state and terrain update. Actual fragment count, GPU time and FPS not measured; this removes the expensive shoreline/detail computations from every pixel that uses the explicitly flat editor branch. No browser.

## Phase 32 — reuse exact unchanged terrain height samples within live road drag (fixed)

Rust's initial live schematic still spent significant CPU on repeated base-zone land heights and copied terrain indexes. During one drag only, retain a copied immutable terrain sampling snapshot and bounded exact XZ height memo (32,768 entries, signed-zero distinguished). Every preview rebuild checks relevant terrain fields recursively by exact values, including same-reference/in-place polygon/height edits/base zones and analytical width/bridge extent; any change or map/drag replacement resets the snapshot and height memo. All current road curves, widths, bridge profiles and joins still freshly computed; only unchanged terrain sampling is reused. Clear on leaving live drag/disposal. Default only authored base elevation/flatten terrain, not sparse-only VP1 or ungraded small maps.

Four focused real-Three tests including new bound/terrain mutation/map reset fixture pass. `node scripts/benchmark-editor-road-live-memo.mjs` forces original/memo paths for 30 rapid in-memory movements of one actual authored road control point per map; every schematic position/index/attribute byte matches every frame. Subsequent live preview CPU medians VP1 7.09/7.75ms (memo not default), Rust Harbor 19.31/8.65ms (10,791 exact cached sample coordinates), Mangrove Bay 1.17/1.11ms (memo not default). Earlier full actual Rust road rebuild ~764.59ms. This is repeated live preview build cost only, not browser FPS. Final pointerup still rebuilds actual detailed road once via coordinator. No saved map changes.

### Editor Fast terrain preview (coarse cap, exact authored outline)
Editor-only `EditorTerrainPreview.render(island,map,draw,{enabled,live})` shows the actual authored outer ring, holes and separate islets with a flat color and coarse 16m grade sampling; no beach masking, micro contour refinement or decorative walls. Restores original visibility in finally, respects islet visibility, no raycast, no authored writes; Detail retains exact terrain. For legacy terrain, uses the same analytical plateau edges as the full terrain builder. Call invalidate for in-place paint/coast changes, reset before changing maps, dispose at teardown. Main controller owns exact finalized rebuild after drag; brush operations needing detailed feedback can bypass preview independently.
Actual authored CPU-only benchmark (`node --expose-gc scripts/benchmark-editor-terrain-preview.mjs`, three in-memory coastline moves): Vice Key detail 84,385 land triangles / 6 draws to 5,864 / 2, full rebuild median 1812.05ms vs coarse 11.58ms; Rust Harbor 231,678 / 6 to 11,637 / 2, 964.09ms vs 24.72ms; Mangrove Bay 5,136 / 18 to 634 / 2, 16.44ms vs 1.74ms. Cold coarse build 13.14 / 31.86 / 1.26ms. These are CPU build timings and submission potential, not GPU FPS. Rust remains notably slower than flat maps; optional coarser live-only boundaries remain an option after manual editor review. Focused fixtures verify shore vertices, actual grade samples, hole ray, immutable copied inputs, islet switch, draw exceptions, reset/dispose.

### Discard Fast previews on world replacement
Motion and road preview `reset()` explicitly release preview-only buffers and clear captured roots, records, source maps and live sample references even if Detail is active and the old preview is never rendered again. Reset is idempotent and retains only the small reusable renderer wrapper/material. Editor integration calls reset before rebuilding a different world. Targeted reset/reuse tests supplement existing exact original visibility fixtures.

### Editor object picking broad phase (experiment, not activated)
The existing click raycast was compared against conservative world-space mesh-sphere AABB per-root filtering on actual editor-like authored geometry, 81 orthographic screen rays per map; all hit IDs, ordering, face indices, distances and points were equal. VP1 roots 1281→34.84/click, but median 2.584ms→2.830ms; Rust 2233→1.48, 1.208→1.562ms; Mangrove 622→12.11, .270→.346ms. The extra exact traversal is slower, and caching arbitrary nested meshes risks stale selection after authoring edits. No production picking change; original picking only occurs on pointerdown/double-click, not continuous drag. Reproduce with `node --expose-gc scripts/benchmark-editor-pick-prototype.mjs`.

### Exact cached editor road snapping
Extracted continuously-called snap operation into `EditorRoadSnap`; weak per-road cache validates coordinate and smoothness values including in-place edits/signed zero and samples exactly the original 4m spline. Conservative full sampled-curve bounds skip only impossible candidates; original node-first, segment order, distances and strict tie-breaking preserved. Offline exact reference benchmark: 10,048 authored/mutation/degenerate/tie queries over ten maps; 800 pointer-like queries VP1 87.068→29.500ms, Rust 70.583→16.542, Mangrove 19.104→4.019, Coral 45.186→5.236, seven other maps also faster. CPU-only, no FPS claim. Reproduce with `node scripts/benchmark-editor-road-snap.mjs`.

### Reuse unchanged editor road overlay meshes during drag and drawing
Road overlay now caches each road's exact traced section, control coordinates, AI-closure endpoints/flags and selected-handle state, with value-checked invalidation even on same-reference edits. Reuses unchanged line/handle buffers (does not rebuild hundreds of unrelated objects) during a deferred node drag, while selected/changed roads, section picking, closed-path HUD and handle geometry remain authoritative. A separate tiny drawing preview updates only when its snapped position changes; normal hover no longer rebuilds all road meshes. Removed roads and deactivated mode release owned line geometry, shared handle geometry retained. Full reference parity compared all path/span data, closed paths, line/handle positions/material/order, in-place changes, selected road changes and road deletion in 24 drag +30 draw frames per map. CPU medians VP1 drag .723→.128ms, drawing hover .530→.016ms; Rust .860→.187 and .813→.022; Mangrove .139→.049 and .139→.014. Allocation/CPU wins, not FPS. Reproduce `node scripts/benchmark-editor-road-overlay.mjs`; existing targeted road/drag checks plus lifetime fixture pass.

### Editor foliage brush indexed clearance and erase (exact stroke-local)
Ordered bounded AABB cells narrow road pavement and frozen-in-stroke obstacle footprint candidates while retaining original SAT, first road heading/rotation trials, same-stroke reservations and live trunk-position checks. Road index invalidates via explicit pavement revision/replacement/length; no saved map or terrain changes. Builds lazily only after 8 placement attempts and sufficiently large footprints (road ≥1024, obstacles ≥512); single clicks and small maps retain linear behavior. Erase query keeps original record order, builds after 12 narrow queries for ≥512 eligible records, and returns the whole list for >96m bounding spans/invalid/oversized cells; original exact capsule/deleted checks stay in coordinator. Stroke lifetime must end on tool/map change; erase never moves trees during the stroke.
Actual authored world clearance benchmark includes setup and candidate narrow phases, compares exact acceptance and final yaw for seeded authored-size candidate meshes (model construction unchanged). Final controlled cold 300 dabs VP1 8.360→3.631ms, Rust 14.655→3.932ms, small Mangrove 3.439→3.340 (linear default). Single click ≤1.01ms baseline and ≤.84ms indexed branch, cold VP1 30 dabs 1.517→2.189 due occasional one-time setup; Rust 2.566→1.594. Adjacent 150-dab erase VP1 1.447→.392ms, Rust 3.598→.530; large-jump synthetic cases modestly slower before tightened long-span fallback and are not the intended optimization. Small map erase stays linear. Seven focused brush tests/85 assertions include revision replacement, original heading priority, reservation and candidate ordering. Reproduce `node --expose-gc scripts/benchmark-editor-foliage-stroke.mjs`. No browser/FPS claims.

### Optional live-only Fast shoreline outline
For the active Fast shoreline drag only, `outlineOnly:true` triangulates the actual authored perimeter, holes and islets without inland subdivision. Boundary vertices sample the same landHeight; the interior is schematic, potentially coarse on hilly terrain. The option is ignored when live=false, so normal Fast and full Detail are unchanged. Exact edit/picking/handles and final authored terrain rebuild are unaffected. Actual authored CPU rebuild median VP1 16m coarse 11.28→4.65ms (5,864→1,012 triangles), Rust 23.59→1.30ms (11,637→158), flat Mangrove 1.74→1.65ms (634 unchanged). Focused exact boundary/grade/hole and normal-Fast restore checks; no real GPU/FPS claim.

### Live-data beach paint classifier (no stale cache)
The map editor used to allocate point pairs for every polygon and run costly segment projection/distance tests for every paint stroke even far from the queried location. Extracted standalone `editorBeachPoint(x,z,terrain)`: exact existing last-match paint/erase/turf precedence and shoreline-width fallback; direct even-odd polygon ray on the flat authored coordinates; conservative segment bounds expanded by radius and numeric pad omit impossible distance candidates only. Reads current live stroke coordinates and styles every call, no copied persistent cache/index or invalidation needed, invalid/outsize geometry retains narrow math. Integrate into existing isBeachPoint wrapper for placement hover, foliage/beach props and district paving. Offline 13,245 exact authored/random/brush boundaries/overlap/add/erase/in-place mutation checks, VP1 3,515 queries 222.88→64.55ms, Mangrove 2,040 42.72→23.52ms, Pelican 1,760 28.50→12.79ms, small Rust 1.23→.48 and Sunset 2.53→.71. The alternative value-validated persistent stroke index was rejected (VP1 214.53→231.63ms and Mangrove inconsistent, duplicate coordinate/grid memory). No cache memory and no actual FPS claim. Reproduce `node scripts/benchmark-editor-beach-classifier.mjs`.

### Synchronous editor sculpt coast/grade snapshot
Editor height brush and terrain cap refresh now use one copied/registered terrain sampling view for each synchronous dab/update (source sparse edits, grass cuts and mutable authored rings are never registered or replaced by the sampling copy). The dab still returns the original immutable next-edits/grass-cut operation; all visible/untrimmed/islet cap updates share one snapshot rather than each scan using mutable unregistered coastline. Main's coalesced dirty-patch predicate remains independent. Authored 24 mixed raise/lower/smooth/flatten dabs per map, VP1 39,770 visible cap vertices, Rust116,384: exact next sparse edits/grass cuts, position and normal attribute bytes, bounding box and sphere for every update. Controlled CPU medians VP1 brush3.624→2.526ms, mesh32.203→16.648; Rust .874→.794 and5.837→4.959ms. Clone setup included, no persistent editor registration or FPS claim. Reproduce `node --expose-gc scripts/benchmark-editor-sculpt-snapshot.mjs`.

### Exact saturated sculpt shoreline distance for copied editor rings
The sculpt fade consumes coast distance only through `gradeEase((distance-2)/14)`, exactly saturated at 16m. On opted-in copied immutable editor rings, reuse the existing 16m spatial cells (query cell ±1 in each dimension, original 4m expanded edge buckets) to evaluate the unchanged squared projection/distance for every segment potentially within16m, returning16 only if all are at least16m. Candidate order preserved; bounded 4096 visited-cell cache per copied ring, invalid/unregistered and normal gameplay rings retain original path, raw public shore distance unchanged. When elevation/base grade can need the 157m fade, retain full distance for landHeight; sculpt's separate 16m cap remains exact. Signed zero, exact 16m tangencies, hole/islet coast, positive/negative sparse edits, flatten and base-elevation fixtures checked. Actual authored/script scalar parity 150,598 checks; VP1 11,216 sample pairs 18.96→8.41ms, Rust 3476 3.78→3.05; synthetic positive/negative + holes/islet 15,476 pairs18.92→12.41. Full in-memory 24-dab sculpt brush VP1 raw mutable3.753→1.364ms, refresh32.303→5.088ms (snapshot alone earlier~16.65ms); Rust .809→.659 and4.749→4.204. Exact edit/grass-cut and cap position/normal/bounding box/sphere remains proven. Reproduce `node scripts/benchmark-editor-sculpt-distance.mjs` and `node --expose-gc scripts/benchmark-editor-sculpt-snapshot.mjs`.
The existing height-brush test file has two unrelated stale authored-map assertions: Vice Key currently contains 151 height edits (test expects a flat map), and the Mangrove map no longer contains a Hospital record (test expects that building). Both inputs and schema/tests are unchanged from baseline; six other focused checks passed. No map changes or broad suite/browser runs.

### Exact partial editor terrain attribute uploads
Three r170's actual vendor code uploads entire bufferData on allocation/context restoration, then uses sorted/merged scalar updateRanges for bufferSubData and clears after actual upload. Editor-only current cap/uncut grass/islet attributes opt in to bounded range tracking; positions/normals, geometry topology, analytical normal math and exact box/sphere are unchanged. Track contiguous changed vertex runs, merge nearby gaps and largest-gap partition to ≤8 ranges per attribute; require at least 40% bytes saved or use one full-range sentinel. Union all previous unrendered pending ranges so full→partial, multiple dabs before render and external attribute version changes never omit data. On actual Three upload callback clear pending range state, including first allocation/context restoration; custom callback/interleaved attrs remain original. Geometry replacement registers its new attributes; shared cap/chunk attributes are same object. Debug rollback local URL `?editorFullTerrainUpload=1` (or build option editorPartialTerrainUploads:false); no settings/map/gameplay changes.
Actual authored 120 in-memory brush neighborhoods per map with exact position/normal bytes/bounding box/sphere verified after every update and simulated Three post-upload callback: VP1 full102,021,120→26,557,392 requested bytes, median850,176→114,072, CPU1.232→1.225ms; Rust170,280,672→3,966,168 bytes, median1,826,976→18,744, CPU2.706→2.683ms. Up to 16 subranges across position+normal for a cap; bandwidth census and CPU only, actual GPU timing not measured. Two focused coverage/version/full-fallback/replacement tests (1196 assertions) pass. Reproduce `node --expose-gc scripts/benchmark-editor-sculpt-upload.mjs`. Integration must preserve main's exact bounds.patches union predicate.

### Exact two-pass plain editor cap bounds
Three r170's computeBoundingBox + computeBoundingSphere rescans the same ordinary xyz buffer for the box twice. Registered editor cap Float32 xyz/no-morph/default getters use one exact min/max pass, the original Box3.getCenter and exact dx²+dy²+dz² radius pass, preserving the reused Box3/Sphere identities, values and signed zero. Empty/nonfinite, normalized/interleaved, morph and custom-getter attributes fall back to Three unchanged; gameplay/unregistered and the local full-upload rollback keep original bounds. Actual authored100 coordinate-change updates: VP1 39,770 verts .433→.125ms, Rust116,384 1.296→.387ms (CPU-only), exact box min/max, center and radius on every update. Combined focused upload/bounds tests 1247 assertions pass. Reproduce `node --expose-gc scripts/benchmark-editor-terrain-bounds.mjs`.

### Dirty cap vertex cell index (measured prototype, not activated)
Compared exact original ordered dirty-rectangle + coalesced patch-union candidate lists against a 16m XZ vertex grid over 120 actual brush regions. VP1 full-scan .141→.109ms median after2.149ms cold build, Rust .390→.071ms after5.533ms cold build; Rust 13,966,080 tested vertices→162,275 candidates, exact selected iteration order/union. Large-cap-only could help repeated long sculpt strokes, but adds topology-index memory and cold construction latency for a small absolute .32ms gain; leave ordinary scan until justified by manual profiling. Reproduce `node --expose-gc scripts/benchmark-editor-terrain-vertex-index.mjs`.

### Keep temporary visual-mask bounds out of authoritative placement cache
Combined editor integration can hide nested category records (e.g. a car/prop under a building) before Fast proxy generation. Such a partial visual silhouette must not populate the reusable logical bounds later used by exact foliage clearance/placement. `EditorMotionPreview.render(...,{cacheBounds:false})` bypasses the authoritative bounds WeakMap (both read and write) while any category mask is active; render reuse invalidates if this cache policy changes. Default true retains original behavior. Integration passes false when any building/foliage/car/prop category layer is disabled. Focused cold/warm cache mask and restoration fixtures ensure full original bounds return after draw, selection unchanged.

### Explicit opt-in procedural editor resource ownership
The procedural builder's existing full disposer is appropriate only for its established callers; editor default/added roots previously discarded it and released only merged batches and declared private textures. New editor-only `trackEditorResources:true` captures fresh geometry-helper allocations during the synchronous builder scope, plus explicitly local cloned helper material and materials referencing that builder's declared private textures; no inferred ownership of globally cached geometry/material, Mangrove/Rust direct assets, or other unknown props. Preserve default gameplay/full legacy disposer behavior. Map editor opts in via populateIslandWorld and createAssetObject only, including independent ghost previews. `adoptProceduralHouseEditorBatchResources` adds explicitly owned merged buffers, `pruneUnrenderedProceduralHouseEditorResources` once after initial batch drops captured allocations removed before first draw, clone aliases retain source owner with `retainProceduralHouseEditorResources`, and `releaseProceduralHouseEditorResources` frees only once at final alias retirement (including batch buffers + private textures). Tracked ghost cloned materials remain independently disposed by preview owner, no overlap. Untracked/replacement legacy paths remain existing. The helper is idempotent; retained aliases do not dispose source resources early.
Real Three fixtures: policeStation 194 captured resources initially, 185 unrendered pruned, 9 builder resources +6 batch resources +2 declared textures; releasing source while clone live fires zero dispose, final alias exact once. Actual authored Vice Key135 tracked procedural roots: 15,470 initial captured resources, 13,232 removed before first render, 2,238 retained private nonbatch allocations +821 explicitly owned batch buffers +422 declared textures; repeated world construction shares 9 cached references, none disposed; direct Mangrove/Rust shared-cache roots remain untracked. Three focused tests/5654 assertions include pending aliases, initial prune, ghost cloned-material swaps, repeated authored world and unchanged gameplay path. Resource counts/lifecycle only, no browser, VRAM or FPS measurements. Unknown ownership intentionally remains on legacy fallback rather than arbitrary shared-cache disposal.

### Opt-in actual editor performance diagnostics
Optional local-only `?editorPerf=1` panel/collector records actual raw rAF callback timestamps during active editor work, separate rendered-frame intervals, actual CPU total/update/render/after timings and Three renderer.info draw/triangle/line/point totals per scene draw. Reset at idle/hidden/config boundaries (no invented idle FPS), distinguish active overlay-only callbacks, rolling or bounded Start/Stop capture, actual effective preset/mode/region/gesture/layer flags, mixed configuration warning, optional named work counts and local Copy JSON. Disabled factory returns null with no panel/frame wrapper, no telemetry. Existing mini FPS meter remains; integration wires scheduler callback and existing drawStart/lastDrawAt/renderer.info values. EN/PT-BR/ES/IT interface. Manual same-view pan/road/coast A/B instructions in docs/editor-performance-diagnostics.md. CPU submission and actual Three counters are **not GPU execution/presentation FPS**; no browser tests or network telemetry. Pure collector tests cover fake timestamps, idle/reset, active overlay callbacks, bounded capture, config changes, exact percentile/counters, optional cumulative Three per-pass deltas (reset/missing data unknown), immutable reports and localization: six focused tests/62 assertions.

Diagnostics idle follow-up: enabled-only single delayed callback-based idle check covers overlay-only active brushes after the ordinary scene-draw timer stops. Continuous requested callbacks retain long stalls in their actual rAF interval samples; only on-demand quiescence or explicit hidden/loading transitions break continuity. Frozen/disposed panels clear the timer; disabled path remains null. Added fake-timestamp continuous-stall/on-demand boundary regression.
