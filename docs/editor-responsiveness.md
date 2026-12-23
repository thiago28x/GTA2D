# Map Editor responsiveness

This editor-only branch starts from the broader reliability review, but is not a deployment. The editing contract is unchanged: full-accuracy picked/selected objects, gizmos, parking spots, authored positions, paint strokes, undo and Save File. Simplifications affect what the editor draws or when optional previews run, not what it saves or how gameplay renders. Tests here are deterministic/local CPU checks, not device FPS.

## 1. Only run frames that have editor work

The editor previously queued another animation frame unconditionally. It skipped some draws, but still entered the frame function while stationary, polling preview state, overlays, camera and the FPS meter. It now has one demand-driven scheduler. Pointer/keyboard/editor invalidations get at most one queued frame; brushes explicitly wake their shared queue. Only held camera/rotation keys, active traffic/people previews or pending work keep it running. A settle timer restores the preview when motion ends, and a single idle timer updates the meter. Hiding the tab stops frame timers, and returning or resizing wakes a fresh frame without a simulation-time jump.

- Verification: 100 invalidations → one pending frame; advancing a further 240 simulated refresh intervals while idle schedules no work. Background suspension, timed settle/cancellation, continuous held keys/animation and resize/resume are covered (3 scheduler tests, plus 6 existing map-session tests; 17 expect-style assertions and independent Node assertions).
- Next measurable hotspots: real object/parking/model-scale drag previously stayed in full-detail mode, the original detail toggle scanned the object registry on every draw, raw pointer updates can trigger a pad-inspector rebuild, and undo stores whole repeated JSON snapshots.

## 2. Coalesced object tools

An absolute object, transform handle, marquee, prop, placement ghost, or global-scale gesture now keeps only its latest pointer sample per frame. A matching pointer-up applies its coordinates before committing even if no frame ran; stale samples cannot touch another pointer or edited map. Relative orbit/pan and multi-point brush input retain their separate semantics. Cancel/escape/blur/map change/undo restore in-progress object/prop transforms instead of saving them accidentally. Active pointer transforms cannot be picked up by autosave.

Live object movement still updates actual pads, axes and selection coordinates, but no longer recreates the unsupported-ground warning and pad form during every sample. Camera redraws don't rebuild unchanged parking markers. An exact round trip to the original pose is not a reason to delete surrounding foliage. Deterministic fixture: 240 absolute samples before one frame yield one update, with separate checks for modifier changes, release coordinates, wrong-pointer events, cancellation and new gesture identity. This is an input-work count, not device FPS.

## 3. Fast and Detail, and road editing

The editor gear opens **Editor performance**. Fast is the default and uses a 3× scene pixel scale rather than Detail's 2× (a 1920×1080 example uses 230,400 instead of 518,400 scene pixels). Fast turns off normal outlines, shadows and the separate native sign pass by default, substitutes render-only proxies for unselected objects, and uses a low-detail road layer. Each setting remains independently adjustable for each preset, with previous Graphics choices retained under Detail. No preference becomes an authored map setting. None is enabled for gameplay; the shared renderer's native-sign default stays on.

Selected objects, associated parking cars, active building props, selected exact road components, real pads and placement gizmos remain available; masks only apply synchronously when drawing and always restore the original scene for picking. Fast pauses optional simulations/labels during movement without changing their panel requests or clearing the existing simulated actors; when it settles they resume. Future optional tools can register a layer with per-preset defaults, an optional pause-while-moving flag, and modes where the layer is essential. Register a layer near the core descriptors and gate both its preview computation and draw visibility, not its authoring data.

Road vertices use the exact live sampled spline/bridge heights for a schematic view and exact handles during the gesture. Only a committed changed pose rebuilds the whole road (once) and checks the final pavement for foliage; moving past a tree before dropping somewhere else does not delete it. Escape, lost pointer, mode change, loading another island, and undo can discard the current gesture. Reference authored road meshes vs schematic: Vice Key 244,736 triangles and 4,354 draw groups vs 5,996 and one; Rust Harbor 769,968 and 13,674 vs 9,802 and one. Measured on built geometry and CPU fixtures only, no device FPS. See render ledger phases 28–30 for exact parity and reproduction.

## 4. Bounded, exact undo history

The editor keeps at most 80 revisions, sharing unchanged object rows and map sections as immutable JSON. The undo diff compares row identity after serializing only the current normalized state; it no longer reparses an entire previous island and serializes all its old rows for each change. Redo survives exact no-op commits. Undo/redo produce the same ordered JSON and the same terrain/roads/zones/ground/object flags; moving the cursor is separate from applying the map, and stale steps cannot advance it. Browser draft and file save still receive ordinary complete normalized JSON.

Run `node scripts/benchmark-editor-revisions.mjs` to compare 80 one-object edits using real authored snapshots, including generating the full draft JSON after each logical commit. Seven-run medians in this checkout: Vice Key 778 → 375 ms (33.1M → 423k retained JSON code units); Rust Harbor 1,192 → 402 ms (55.5M → 711k). Every JSON string and diff matched the prior code. Text inventory is not JavaScript heap usage; measured CPU is not editor FPS. Seven focused tests covered reverse/forward exactness, terrain and zone flags, unchanged redo, resetting maps, and authored input mutations after a snapshot.

## 5. Sculpt preview transactions

A sculpt stroke still applies each accepted dab to the editable height and grass data. It now updates GPU-visible vertices and analytical normals once per animation frame (and flushes the final sample on release), not once per input sample. The dirty footprint is the exact union of the dab regions, not the entire bounding rectangle between distant inputs. Stale work is discarded on a new island. A 24-dab fixture changed 24 geometry refreshes into one and matched positions, normals and the final bounding sphere byte-for-byte; no gameplay renderer behavior or history data changed.

## 6. Dirty tile district painting

The district brush still uses the same cell, radius, and protected-land rules. Its preview re-triangulates only modified 12×12-cell tiles, not every painted zone on each preview tick. It flushes a pending update even if the mouse stops before the preview deadline, and finalizes one history entry on release. Protected cells, selected tool feedback and authored schema are untouched. Labels/stats refresh after the gesture rather than walking the whole grid for every input sample.

In a 1,600-cell fixture on authored Rust Harbor terrain, 24 small brush updates took 551 → 33 ms across seven CPU runs, with 960,000 → 86,400 terrain-height samples. Static draw groups increased from 3 to 34 for this overlay only; tiles can be individually culled outside the viewport. The exact triangles/materials and protected-cell state were verified. This is a geometry/construction benchmark, not device FPS.

## 7. Coastlines, lower-cost landscape, and map switches

Fast can draw a coarse terrain surface with the actual authored outer ring, holes/islets, and real sampled elevations. It is independent of road detail, water detail, and object proxies; terrain brushes still see their real editable surface and materials. Coast vertices and falloff neighbors update with exact snap and handles as the pointer moves. Only the finalized gesture rebuilds authored land and roads, including the final sample released before a frame. An exact-return gesture is a no-op; cancelling an inserted vertex restores its original outline and beach widths; a late pointer cannot change a new map. Fast schematic water also skips per-fragment shoreline work under a separate setting, without affecting the game water path.

Reference authored CPU rebuilds for one coastline edit: Vice Key 1,812 → 11.6 ms; Rust Harbor 964 → 24.7 ms; Mangrove 16.4 → 1.7 ms during preview. One exact rebuild still occurs after the user drops a changed vertex. Old preview GPU objects/data references are released when switching islands even if the previous map was last viewed in Detail. Road gestures do not unnecessarily rebuild unchanged terrain previews. 19 focused tests covered exact geometry, tool transactions, optional water, and original visibility/reset.

## 8. Dragging and selecting lots/groups

Whole-lot and implicit child selection now use an ordered record index. Selecting 300 objects no longer runs 300 full passes over a 2,232-record island for each selection refresh, and record additions, replacements and relationship edits invalidate the index. Deleted records are checked live. A 2,232-candidate marquee fixture reads the canvas rectangle once instead of 4,464 times; it reads dimensions once, keeps inclusive screen/clip boundaries, and updates only its DOM rectangle until a real selection changes. No changes to selected vehicle/lot membership, hidden-original picking, or saved IDs.

## 9. Targeted terrain fitting and slope-safe gizmos

Object grading now has an explicit editor queue. Camera-only frames with the same island, record membership and transforms do not scan the whole record map. Moving a selected object, changing model scale, or applying a replacement/terrain/road/lot edit schedules the required exact grade reconciliation using the existing surface/foundation math. The fixture inspected 2,232 records on first build, zero across 60 unchanged frames, and one for a one-record edit.

A horizontal gizmo now preserves an object's current terrain grade while changing its horizontal position. Previously each axis sample replaced the Y coordinate with the drag's initial Y, while grade updates applied only the delta from the previous sample; several moves uphill could leave an object sunken. Cancelling a move also restores the *original* grade along with the authored pose, rather than reinterpreting old Y with the last live grade. Sloped multi-sample placement, exact cancellation, membership/terrain invalidations, and region-safe sculpt scheduling passed focused tests.

Object transform release now limits pavement cleanup to the records that actually moved. A displaced car or prop no longer erases trees on unrelated streets; editing a road still checks its committed pavement. Related building foliage is checked against the changed footprints only. The ground rebuild owns driveway regeneration, removing a duplicate pass at release. Returning to the exact authored pose triggers neither cleanup nor a new history item.

## 10. Exact road alignment while placing/moving objects

The editor reuses an exact sampled road-edge query while auto-aligning buildings and joining driveways. Bounded queries use conservative width-expanded cells; the original narrow phase still resolves distances, side normals, yaw and ties in authored order. A one-off read uses the original direct path, and a topology edit or island change discards all cached samples. Unlimited shortest-road queries retain the full sampled fallback.

4,500 deterministic queries over all ten canonical islands matched all return fields. Node medians for 400 nearby editor queries were Vice Key 67.11 → 1.60 ms and Rust Harbor 73.39 → 1.25 ms (cold index construction 1.35 and 3.92 ms respectively). Run `node scripts/benchmark-editor-road-frame.mjs`. This is query CPU only, not editor FPS or geometry simplification.

## 11. Parking marker reuse while dragging

Parking/berth pads and arrows keep their actual hit meshes and dimensions during transforms. Moving one owner updates existing markers in place; only appearance/shape changes rebuild a marker. Deleting/closing stale spots releases owned resources exactly once, including the material shared by the arrow shaft and tip. Tests matched exact world matrices and first-hit ordering through drag, style changes and reordering.

The 120-marker/60-frame CPU fixture (three moving markers) took 173 → 2.4 ms for construction/update, with 7,200 repeated marker constructions avoided after the first draw. Run `node scripts/benchmark-editor-parking-overlay.mjs`. Terrain/parking positions, materials and saved records are unchanged.

## 12. Final foliage, beach, and live shoreline wiring

The viewport now uses exact indexed candidates for long foliage erase/plant strokes with small-stroke and wide-sweep fallbacks, exact live beach masks without stale caching, and the ultra-light outer/hole/islet coastline triangulation only during Fast coastline drags. The shoreline keeps each authored boundary vertex's real height; it omits expensive inland subdivision while moving. The measured Rust outline pass cut the coarse live preview from 23.6 to 1.3 ms (11,637 to 158 triangles), before the normal final commit rebuild. Detail and settled Fast keep the graded cap. Population panels now remain usable during paused/disabled previews without starting AI, and the map switch resets focus/navigation to the new island without dropping same-map list state.

23 focused checks and the 384-module editor browser-target build passed, without launching a browser or changing the canonical authored map files.

## 13. Shared brush tool plumbing

Terrain, foliage, beach-prop and district brushes now register small adapters for stroke ownership, hover, sample application and finishing. The shared queue takes one canvas viewport measurement per flush, keeps an ordered bounded multi-point path (unlike an absolute object transform), and rejects old stroke/foreign pointer samples. A pending accepted stroke is finished on the **outgoing** island before its browser draft is written when changing maps. No samples are accepted while the new island is loading.

Future population painting can add an independent performance layer and register a brush adapter. The adapter owns its authoring data, exact dirty cells, final sample and one history commit; the queue does not know the map schema. The scoped outline/terrain changes also invalidate old coarse terrain after live sculpt edits and avoid constructing hidden detailed chunks while Fast is displaying a schematic terrain pass.

## 14. Optional road-lot previews

The road tool's optional lot preview keeps exact generated geometry until its road, terrain, authored map revision or record membership changes. Fast can independently suspend it while moving without re-running lot clearance calculations or using stale visible geometry. The actual Populate Plots command still computes current zoning and blocker data separately. A 120-frame fixture reused one calculation and the same owned geometry, skipped work while paused, and rebuilt/disposed precisely once when the map revision changed.

## 15. Exact ground picking with fewer samples

A terrain ray stops iterating only when the next horizontal plane is bit-identical to the one it just intersected. All 4,000 picks across the ten authored islands exactly matched the old four-iteration points, with 8,502 instead of 16,000 height samples. An unchanged terrain-handle or story-mode hover also no longer requests a world render; changed terrain targets, actual camera motion, brushes, fence and pole tools still wake the frame scheduler.

## 16. Camera settings belong to each island

Camera projection, view presets and saved-pose validation now live in their own module. A queued camera preference captures its island and coordinates rather than looking up whichever island is active when the timer fires. The outgoing committed island saves the latest movement before a valid switch; an island with no saved camera opens in its own Overview rather than inheriting another island's zoom/target. Same-map reloads keep the current camera, and two islands can save the same physical view independently. Tests exercised stale timer callbacks, missing/malformed values, clamps and exact orthographic projection.

## 17. Locked scenery does not recompose its matrix every frame

Only editor-owned locked island geometry (terrain, roads, poles, walkways and their replacement meshes) freezes its fixed local matrices. Editable buildings/cars, ocean and every ordinary gameplay scene stay dynamic. Rebuilding scenery initializes the new transforms at the authored pose; changing planter density invalidates the editor mask cache and applies the same exact matrix initialization to replacement plants. Debug rollback: append `?editorLiveMatrices=1` to the map editor URL (or `&editorLiveMatrices=1` if parameters already exist).

The actual authored scene CPU benchmark verified every locked world matrix unchanged and confirmed a real editable object's motion still updates. Median Three matrix-update work per simulated frame: Vice Key 7.54 → 6.17 ms, Rust Harbor 10.06 → 6.13 ms, Mangrove Bay .539 → .491 ms. One-time fixture freeze costs were ~11/16/1ms respectively. Run `node scripts/benchmark-editor-fast-proxies.mjs`. No GPU/device FPS claim.

## 18. Terrain and model resources have explicit owners

Coalesced sculpt updates send only the exact changed position/normal ranges when the estimated saved bytes justify the additional upload calls. Pending ranges stay covered until Three acknowledges an actual upload; first allocation and large/fragmented ranges still upload in full. Bounds retain exact boxes and spheres. Across 120 representative authored neighborhoods, requested position/normal bytes were Vice Key 102 → 26.6 MB and Rust Harbor 170 → 3.97 MB. This is requested CPU-to-GPU data, not measured GPU timing. Disable the optional upload path with `?editorFullTerrainUpload=1` while comparing.

The editor retires explicitly owned procedural geometry, materials, textures and adopted mesh batches after the last source/clone/preview is gone. Cached or untracked shared art isn't freed by guessing. In the actual authored Vice Key repeated-world fixture, 135 tracked sources retired 2,238 additional non-batch private resources and 422 textures once, along with 821 owned batch resources; unused initial buffers were dropped before drawing. The 12 focused resource/terrain tests had 10,072 assertions. Layer visual masks don't contaminate logical bounds used for planting and placement.

## 19. Interrupted editing is explicit

Lamp and pole drags keep the visible marker attached, cache one live endpoint, and apply the exact last pointer coordinate only after a real move. Roadside planters can show independently from road mesh detail outside a live road edit. Fence/path and transform gestures belong to their initiating pointer; an unrelated touch cannot clear a mouse stroke, and a delayed event cannot cancel a recaptured pointer. Losing a gesture rolls back temporary transforms while previously accepted paint becomes one normal undo entry. No partial edit is carried across islands.

## 20. Conflicting map writes cannot erase newer work

Both local server paths return a revision of the exact file bytes used for the loaded map. The editor sends this revision for each ordered write; if another tab or a prior external edit changed the file, a guarded write returns a conflict without modifying it. Old programmatic flows and the explicit corrupt-source repair path remain compatible. Protected direct-local restrictions still apply. A local recovery slot keeps the losing tab's last accepted draft independently of the winning tab's normal autosave cleanup. Reload shows the newer disk version and offers **Restore Conflict Draft** independently of ordinary recent edits. Restoring or revising this conflict draft never auto-applies it. Review and use explicit Save File. Export JSON before closing when persistent storage is unavailable. An unrelated process writing concurrently without using this server does not participate in the authoring protocol.

Local fixtures exercised genuine normal and legacy HTTP writes with two clients, own queued writes, delayed map read/generation, external changes, corrupt recovery, and local route boundaries. Recovery tests also proved separate draft cleanup and explicit confirmation after reload.

## 21. Measure what your own editor actually does

Open the local map editor with `?editorPerf=1` to enable a temporary panel for real callback intervals, CPU update/draw, and actual Three renderer draw and triangle counters, including per-pass counts. It is opt-in, network-free, and isn't imported for ordinary editor or gameplay. Hidden and on-demand-idle durations are not labeled slow active FPS. See the [manual Fast/Detail capture](editor-performance-diagnostics.md).
