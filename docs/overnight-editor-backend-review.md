# Local editor backend performance

## Healthy local autosaves: defer unused gameplay reconstruction

Local `PUT /__save-map/:region` previously wrote an atomic validated map, then synchronously rebuilt an empty pinned gameplay room on every save. That room's construction includes a full world layout, road/traffic network and NPC simulation initialization, though the editor does not use it.

Normal healthy-source autosaves now defer **only** healthy empty pinned room reconstruction; non-pinned stale rooms are retired as before, and corrupt source or rescue-room repairs still rebuild immediately to restore editor diagnostics/health. Canonical validation, persistent deed placement checks, atomic file/fsync/rename, cache invalidation and strict map-revision inspection remain unchanged. Every incoming lobby/direct JOIN already calls strict room-map refresh before admission; a ticket for an earlier revision is rejected rather than joining the stale layout. Occupied/pending-ticket rooms retain existing protections.

Actual local HTTP benchmark, **disposable copies** of authored Vice Key (~764KB), 10 measured PUTs after warm-up with changed fixture-only map name, combined review baseline `904726c` versus this change:

| Operation | Baseline median | Deferred pinned rebuild |
| --- | ---: | ---: |
| Full local HTTP save | 300.05 ms | 125.69 ms |
| Gameplay room reconstruction within save | 195.65 ms | 0 ms |
| Explicit source inspection calls | 6.52 ms | 7.64 ms |

~58% shorter request time; validation/disk durability still paid, and the required new-room construction occurs only on the next actual admission. This is measured local server time, not a browser FPS claim. Repeat manually with `bun scripts/benchmark-local-editor-server.mjs` from repository root; the harness creates/removes only temporary copies. The same harness logs empty-server process CPU for the separate quiescent-idle optimization.

Five targeted tests / 80 assertions: healthy multiple edits preserve old pinned room until admission, valid next join sees latest authored map, stale ticket rejected, existing malformed-source strict startup and local repair health/diagnostic recovery stay correct. No browser and no real map writes.

## Room quiescence and accepted transaction lifecycle

Before pausing an editor's unused simulation, the room must actually be quiescent. Existing disconnect persistence waited for mission/collectible/fine/challenge work but did not track asynchronous outdoor shop, interior, companion order and Pay 'n Spray requests. A disconnect/reconnect could load money before that accepted debit finished, and a delayed respray could repaint a different driver's car or update the replaced actor's balance; its lifetime counter could also miss final flush.

The room now registers each returned async action synchronously in both the actor and room's pending sets, unregisters on either resolution or rejection, refuses new operations on the departing actor, and waits already accepted work before finishing departure/stat/level persistence. Ordinary synchronous NPC menu actions retain their existing return shape. A transaction accepted while the original player was valid still settles its original receipt; no new/repeated charge or automatic monetary reversal is introduced. Late respray world effects require the original connected actor and compatible driver; owned paint receipt and wallet remain durable, active quote references are removed on leave. The exact existing receipt is still replayable without modifying a different car. Failed sibling work cannot skip the remaining accounting.

Unified `hasPendingWork`/registry `hasRoomWork` guards both stale-map replacement and ordinary empty-room retirement: room actions, departing checkpoint work, periodic checkpoint, actual challenge settlement, players, live tickets and pending joins. This also restores the challenge-pending reaper guard lost in an earlier branch integration. Standalone account operations that don't drive room simulation remain independent. A genuinely unresolved storage operation intentionally keeps the room alive rather than guessing that it finished.

Targeted Memory and disposable PostgreSQL regression: hold legitimate shop/interior/respray transactions through disconnect, genuine committed PostgreSQL debit awaiting response, reconnect wallet balance, late repaint cannot touch another driver, exactly-one receipt and stat, unexpected companion action rejection still drains final stats, pending challenge/ticket/join prevents reaping, existing takeover and respray regressions. **13 tests / 132 assertions.** No real game account, provider, or browser.

## Stop unused local simulation while authoring

The normal local game/editor launcher now opts into a quiescent-room pause. It still checks wall time and registry state in the existing timer; only simulation ticks stop when zero players, tickets, admissions, accepted room actions, departure/checkpoint or challenge work remain. The accumulated elapsed time resets every idle pass, so a resumed world never catches up minutes of editor-only traffic/NPC movement. Tick metrics are cleared once when entering idle. Production, ordinary direct server/test construction, explicit manual steps and the story/dockside preview launcher retain their previous behavior.

The disposable local server harness ran two seconds each after warm-up:

| Empty local gameplay rooms | Baseline combined CPU | Quiescent CPU |
|---|---:|---:|
| Vice Key | 314.38 ms (39 ticks) | 35.83 ms (0 ticks) |
| Vice Key + Rust | 653.05 ms (40+40 ticks) | 33.44 ms (0+0 ticks) |

Post lazy-save but pre idle repeat CPU was 279.80 / 551.15 ms. Idle avoids the simulation-driven population growth as expected; numbers are process CPU (not FPS) and host-dependent. The same harness measured a 114.82 ms median PUT after both changes. Focused tests cover actual ticket and delayed JOIN waking, disconnect with accepted work pending, idle wall-clock progress, direct room default simulation, explicit manual stepping, lazy save and corrupt-map recovery: 7 tests / 95 assertions, no browser.

## Authoritative parking layout: cheap whole-road rejection

Every candidate vehicle footprint used to run tangent/normal and rounded-end geometry against every sampled road. On maps with at least 500 segments, a build-local set of conservative road bounds now rejects distant entire roads up front. The original narrow-phase function and traversal order are unchanged and stay available from the original import (implementation moved to `shared/parking-road-footprint.js`). No persistent cache of mutable editor roads, no change to authored placement or clearance. Smaller maps retain the linear path; excessively large or unusual geometry falls back to it. A segment grid and extra collider indexing were evaluated but rejected in favor of this simpler approach.

In a disposable original-vs-new source comparison, 50,000 randomized footprint queries and 30 complete layouts (all ten canonical maps, three seeds each) were identical, including every parked vehicle, building anchor and collider. Warm full-layout median construction in a final ten-sample run: Rust 51.96→46.35ms, Coral 9.35→6.48ms; Vice 41.77→41.64ms (earlier repeated run 45.33→43.24ms, so no dependable Vice full-path gain). These are isolated world-layout improvements, not browser FPS or total save latency claims.

Targeted parking and pier regressions: **21 tests / 173 assertions** including the permanent 50,000 footprint comparison. An adjacent pre-existing building fixture suite reports two unrelated stale expectations (category list omits Props, Colony Deco radius expected 7.9375 but authored value 12.065), not changed by this module.

## Reuse exact roads during synchronous property validation

A single property/deed validation previously recomputed the same authored road samples, intersections and furniture during full layout construction, ground resolution (when cold), and road-furniture collision checks. It now uses the existing explicit immutable road cache only inside one synchronous validation scope, restoring the original registration in `finally` (including nested calls and exceptions). Editor maps remain uncached outside validation; a subsequent drag/edit/undo cannot read stale geometry from this scope. Local validation colliders are immutable for this check and opt into the existing exact static collision broad phase. Every existing deed, blocked-door and four-metre vehicle escape check still runs.

Disposable exact baseline/optimized error-list comparisons: unchanged map, deleted deed, moved deed, modified road. Alternating same-name-only warm snapshots (20 measured pairs) median **91.99→67.14ms**; mixed map changes 547.09→508.40ms warm and 665.60→608.94ms cold in a separate run. Geometry-changing ground reconstruction remains expensive; these numbers isolate validation and do not model editor frame rate. Actual name-only local HTTP save harness median was **88.76ms** after this phase versus 114.82ms before, and 300.05ms before the editor backend changes. Canonical validation and atomic save unchanged.

10 focused tests / 123 assertions include nested/throwing cache scope restores previous registration, same-object road/deed mutation yields fresh check, all ten maps' existing immutable road cache parity, valid and obstructed property addresses, lazy autosave/strict fresh admission. No browser, live account, or user map writes.

## Ground cache correctness: authored proportion and generated-car edits

The ground resolver's full-result cache key omitted `shopMassing`, `roadGen` and supplemental site's shape/provenance inputs. Editing a fish stand's width without moving/scaling its anchor returned the old blocker/lot/driveway geometry; an authored bridge car changed to generated road parking retained the authored bridge exception; supplemental site offset changes could be ignored. Both first scenarios were reproduced against the prior implementation on disposable canonical maps, and no authored map was edited.

Versioned geometry signatures now include the missing actual shape/provenance inputs; ordinary cosmetic color edits of authored models remain outside the geometry key. Reverting a geometry edit still reuses the previous full result (bounded existing cache). 8 targeted tests / 100 assertions include exact cold-rebuild shop width, bridge car reason changes, site offset, undo, and property checks. No geometry algorithm, object placement or graphics quality changed.

## Reuse exact site clipping across genuine object edits

CPU profile of 10 cold Vice Key ground builds attributes ~80% of sampled time to polygon clipping, ~37% to `intersectParts` (2.46 seconds in aggregate). Moving one building still reclipped every unchanged site's capped rectangle/surface against the entire buildable land polygon. A small new internal cache handles just that pure initial intersection. Its outer key is the full serialized resulting buildable polygon once per build, its inner key the exact site rectangle (including -0); road/coastline/margin/shape changes cannot reuse a different clipping input. Values are serialized, so caller edits cannot mutate cached arrays. Failed/empty intersections are retried; oversized geometries bypass; explicit ground cache clear also clears this cache. Neighbour lot clipping, every driveway, fence mask, parking validity, placement/deed validation and geometry rendering still run as before. The cache keeps at most two masks, 512 entries each, and 600,000 characters of keys/values per mask (~2.4MB maximum UTF-16 string payload total plus bounded Map overhead); no unbounded per-drag history.

Disposable baseline-vs-new full ground data graphs match exactly on all ten canonical maps, including owners, lots, patches, fences, parking, diagnostics and Maps. On the three largest fixture sets sequential moves, rotation, resize, road edits, terrain edits and undo also match. Across eight actual object moves per region, warm median full ground build including new key creation:

| Region | Before | After |
|---|---:|---:|
| Vice Key | 508.39 ms | 365.99 ms |
| Mangrove Bay | 147.96 ms | 117.34 ms |
| Rust Harbor | 1293.45 ms | 1122.81 ms |

For ten local HTTP map saves moving the same shop 2cm per fixture revision, median **548.06→358.30ms** (~35% shorter). Run `bun scripts/benchmark-local-editor-server.mjs --move-building` to measure the real disposable geometry-changing request rather than only the name-only case. Host-dependent CPU/request timing, not browser FPS. Road/coastline changes genuinely change the mask and still pay their clipping costs.

12 focused tests / 134 assertions across cache key/ownership/eviction/large input/failure paths, cold parity after terrain/road/move/undo, prior ground signature bugs, property validation and fresh map admission. No browser, provider calls or writes to user maps.

## Foliage painting: preserve world geometry, refresh only displacement

Ordinary catalog vegetation does not own a ground site or block a generated driveway; its only derived-ground contribution is whether the center lies on a validated parking/driveway polygon, hiding it without deleting the authored record. Previously even adding, moving or erasing one ordinary tree invalidated the full polygon rebuild. The resolver now separates only proven passive foliage from geometry-bearing inputs, refreshes that exact displacement set, and keeps existing lot/parking/fence geometry. Unknown assets, house/car/fence/hedge-shaped foliage, duplicate IDs, supplemental sites, overrides, explicit pad/foundation/parent and custom footprint records conservatively remain on the full path. Population settings, map revision, collision layout, authoritative parking and fresh pedestrian network continue to use the full current map.

The per-geometry overlay cache is weakly keyed by the existing bounded ground result, at most four variants with keys no larger than 100,000 characters each; larger paint batches still calculate displacement but don't retain the overlay. All polygon arrays are the same existing immutable geometry (no duplicates), displacement Sets belong to the variant, and explicit ground clear clears overlays. It retains no evicted ground result by itself.

Disposable baseline-vs-new complete ground data (except intentional geometry signature/version) matched across all ten maps after ordinary move, delete, add, rotate, unusual structure and undo where present. Actual complete old/new authoritative layouts (all colliders, anchors and parked vehicles) match on Vice, Rust and Mangrove for add/delete/move/override/unusual hedge. Warm median derived-ground ordinary move/add/delete: Vice 393.35→7.17ms, Mangrove 104.85→3.46ms, Rust 1102.74→24.94ms. Real local HTTP save moving a single authored foliage record per revision: **372.43→95.78ms** median across ten saves (~74% shorter). Reproduce with `bun scripts/benchmark-local-editor-server.mjs --move-foliage` (disposable copies only). This does not claim browser FPS or speedups for actual structure/road changes.

15 focused tests / 156 assertions across passive paint/undo/displacement, exceptional structures/overrides/duplicates, road and terrain changes, actual population cap and authoritative pedestrian network, property/deed checks and previous cache regressions. No user map writes.

## Local vehicle catalog authoring boundary and atomic source writes

Confirmed the legacy studio performance PUT had no peer/origin guard, and the normal game server's route checked loopback transport but not local-dev/no-proxy mode. It also accepted DNS-rebinding Host values. The performance and appraisal writes used direct in-place source writes, so interruptions could truncate the entire imported vehicle catalog; numeric strings, null and booleans silently coerced to numbers.

Both normal and standalone legacy editor routes now delegate one local-only handler: explicit local-dev capability for the normal server, loopback host + peer, same-origin/no cross-site and no forwarded headers, bounded JSON and finite numeric types only. Valid numeric rounding/clamping, price bounds, per-process shared performance/appraisal write queue and success response shape stay unchanged. Both source writes now use the existing durable same-directory atomic writer. A failed write leaves the original and subsequent edits remain possible. No production source writes, no changes to any actual model/price/performance values.

8 focused tests / 85 assertions cover actual normal server capability/no-proxy modes, shared legacy route, malformed/nonfinite/coercion/oversized input, false locality/host/origin, concurrent price and performance fixture saves, failed writer and next request. No browser.

## Traffic Population studio: real normal-dev route and stale-save conflict protection

Confirmed the ambient traffic override editor endpoint only existed in the legacy standalone server, not normal `bun dev`; the legacy writer also replaced a whole imported snapshot, so a second browser tab could overwrite a newer edit. Normal and legacy now expose guarded GET and PUT through the same local-only studio authoring handler. GET loads the exact current source and returns its SHA-256 revision (no-store). PUT optionally compares `expectedRevision` to the source it reads immediately before atomic replacement, returns 409 `revision_conflict` and the current revision without writing on mismatch, and returns the new exact revision after success. Updated UI sends the revision; legacy local callers without it retain compatibility. Same-process two-tab compare/write is synchronous and serialized by the event loop; concurrent independent authoring server processes are not a supported shared-document protocol.

Reject inherited/nonexistent models, boats/planes and holiday vehicles, malformed boolean/weight fields, overlarge JSON, and corrupt or unrecognized current source. Keep explicit weight zero, permitted famous land vehicles, sorting, and existing default-vs-enabled eligibility semantics. Same-directory durable atomic writer; no actual traffic override or vehicle model asset edited.

10 focused tests / 114 assertions include actual normal-dev GET and simultaneous two-tab PUT (exactly one 200 and one 409), re-read and merge with fresh revision, external whitespace revision change, legacy missing expected revision, invalid/malformed/corrupt input and no-write proofs, existing traffic math/override tests and all vehicle authoring guards. No browser.
