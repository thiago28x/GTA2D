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
