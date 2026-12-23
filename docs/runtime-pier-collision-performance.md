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
