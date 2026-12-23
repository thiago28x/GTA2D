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
