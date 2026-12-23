# Authoritative pier collision hot-path performance

Combined review baseline `0696cb0`, CPU profile of a disposable 30-player Vice Key room with normal authored traffic and NPCs: repeatedly reconstructing `getPierDefs(map,true)` accounted for about 58% sampled self time. Every pedestrian/vehicle land/water check scanned hundreds/thousands of unrelated authored objects before checking a handful of actual piers. This happens even inland off the center of a road, not just when boating.

The runtime server now explicitly registers each healthy authored gameplay map's **private collision-only** pier definition list when constructing its immutable room layout. Only `isOnPier` consults this list. The public `getPierDefs(map, includeLandmarks)` function, return ownership, default/override/deleted/added/cloned/Ferris ordering and mutable editor/preview behavior remain unchanged. A new map revision owns a new object and registration; defensive object/terrain/source replacement and object-count change refresh the cache too. Explicit re-registration handles an intentional in-place authored snapshot change; the server never edits an existing live room's map in place. Injected layouts stay unregistered. Weak map ownership means stale rooms can release their pier list, and public callers cannot mutate the cached collision list.

Exact deterministic fixture benchmark, 30 simulated connected actors (15 driven road cars, 15 on foot), 500 manual authoritative ticks, normal authored traffic and NPCs, 15 snapshots/sec cadence. Both paths replay the same random inputs and world clock. Warm 400-tick wall-time for actual room compute, **no profiler overhead**:

| Region | Tick median before → after | Tick p95 before → after |
|---|---:|---:|
| Vice Key | 11.622 → 1.289 ms | 17.545 → 1.820 ms |
| Rust Harbor | 16.620 → 1.006 ms | 18.629 → 1.706 ms |

~89% and ~94% less median tick compute in these fixtures. NPC/vehicle counts (Vice 174/128, Rust 448/95), per-tick actor/vehicle/NPC state digest and captured snapshot wire digest are identical; snapshot bytes also identical (38,597,171 / 26,428,875). No changed simulation rates, collision shortcuts, graphical settings or bandwidth tradeoff. These are deterministic local server compute timings, not production response latency or browser FPS. Reproduce with `bun scripts/benchmark-room-pier-runtime.mjs` (Memory store, no sockets or remote services).

20,000 additional exact point comparisons across all ten maps cover pier, land/bridge, player water and vehicle water predicates; rotated/scaled edge margins, mutable unregistered editor, private/public cache ownership, landmark membership, empty/changed source and explicit re-register are verified. Adjacent authored berth, shoreline and bridge placement regressions: **16 focused tests, zero failures**.

## Existing exact coastline index on server authored maps

After the pier fix, another actual room profile identified Vice Key point-in-polygon and shoreline edge calculations as ~19.3% and ~3.0% sampled self time. The already-tested gameplay coastline/grade broad phase was registered by the client only. The same existing helper now registers healthy immutable authored server terrain at room-layout construction, preserving previous registration across rooms sharing the same immutable terrain. New revisions have new references; injected mutable layouts remain unregistered. There is no new spatial algorithm, no editor terrain registration or collision approximation.

Same exact deterministic 30-player / 500-tick fixture with the private pier optimization enabled in both paths: Vice median 1.456→0.853ms and p95 3.248→1.437ms; Rust median 0.998→0.952ms (minor), p95 1.603→1.446ms. State and snapshot wire digests, actor/traffic/NPC counts and bytes identical for both regions. Reproduce with `bun scripts/benchmark-room-pier-runtime.mjs --coastline`. Existing focused coastline, sparse terrain support, signed-zero/NaN and grade presence tests all passed (7 tests; tens of thousands of sampled points / 51,200 trajectory steps plus sparse trajectory parity). No browser FPS claim.

## Fixed authoritative traffic candidates for dense pedestrian ticks

After the static pier/coastline work, dense Rust Harbor profiling showed
`NpcManager._checkVehicleDodge` and `_checkVehicleImpact` consuming roughly
3.5% and 2.7% of sampled CPU. The walking population scanned every moving car
twice even if distant. During the server Police step the vehicle registry has
already advanced; voice/law/stat callbacks do not change those poses. For
explicit server authority only (at least 64 NPCs and 16 moving vehicles, no
local drivable vehicle array), build a temporary 16 m cell candidate map from
the existing conservative distance prechecks. Buckets retain original source
order, including duplicate objects. The original impact and dodge methods
still make the exact decision and consume all RNG. Local or mutable callers,
malformed coordinates and unusually large search footprints keep the linear
scan. No movement, damage, timing, or traffic spawning rules change.

`bun scripts/benchmark-room-pier-runtime.mjs --npc-traffic` compared the
same 500-tick deterministic 30-player memory-store rooms after pier/coastline
registration. Vice Key tick median 0.951 to 0.828 ms (13%); Rust Harbor 1.085
to 0.931 ms (14%), p95 1.832 to 1.642 ms. Both complete state/wire digests and
network bytes matched exactly. These are local server tick timings, not FPS.
10,004 seeded query points retained all exact range candidates in original
order; 100-NPC/40-car replay had identical state, overlapping first-hit and
dodge callback order and RNG, and the mutable local case used the full scan.
The existing NPC manager tests plus new direct fixtures passed (18 tests).

## Packed spatial grid cell keys

The shared room/vehicle/snapshot `SpatialGrid` was allocating string keys
for every queried cell. Pack two signed 15-bit integer grid coordinates
(-16384..16383 each) into a non-negative exact 30-bit key. Larger,
non-integer or non-finite coordinates retain the original string key,
which cannot alias a number key. This changes only the map key type,
not cell size, insertion order, bucket iteration, distance or radius.
No callers access the internal keys.

Full 30-player 500-tick state and wire digests and byte counts stayed exact
in both maps. With `--grid-key` the repeated snapshot median improved
Vice Key .731→.555 ms forward, .759→.625 ms reversed run order; Rust Harbor
.641→.475 and .637→.455 ms respectively (18–28%). Simulation tick timing
was noisier (Vice Key reverse actually slower), so report this as a
snapshot-path gain, not a guaranteed simulation tick or FPS improvement.
`--reverse` swaps benchmark order to check warm-up bias. Direct differential
tests crossed both signed domain edges, signed zero, fallback nonfinite
keys, upserts/moves/remove/clear and 24,000 randomized queries in three
cell sizes, preserving ordered results (2 tests, 53,032 assertions).

## Reuse the exact key in existing static and NPC indexes

Extracted the same bounded key function into `shared/spatial-cell-key.js`
and reused it in existing static collider candidate buckets, immutable
road-height span buckets and authoritative fixed traffic candidate buckets.
Only bucket-key representation changes, never registration/invalidation,
candidate/source order, geometry, mutable fallback or collision semantics.

`bun scripts/benchmark-shared-packed-keys.mjs` compares the original
published string-key implementations to the new implementations with
100,000 alternating queries per measurement on real authored collider
and span layouts. Direct candidate lookup median Vice Key 7.55→2.55 ms,
Rust Harbor 7.77→2.56 ms (~66%); road-height sampling Vice 27.42→26.80 ms
(small), Rust 16.13→10.15 ms (37%). A complete all-indices 500-tick
30-player replay again produced exactly the same state/wire digests and
bytes; measured full tick median was mixed, Vice .895→.935 ms and Rust
.844→.770 ms, so do not claim a global tick/FPS gain. Existing static
collision/road-height and new ordered NPC/grid regressions passed
(9 tests, 63,147 assertions including 30k points and 60k physics steps).
