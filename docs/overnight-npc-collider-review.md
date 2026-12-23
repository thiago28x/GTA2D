# NPC static collision performance

This isolated change reuses the render review's existing immutable collider index (not a second grid). The NPC circle/AABB resolver obtains the next original array index for its **current** center after each push. It never revisits earlier indices and still ignores small props, poles and lamps exactly as before. Non-registered/mutable fixture arrays and arrays below the existing helper's 64-collider threshold use the unchanged linear path. The client already registers authored world arrays; the server now registers only its newly built authored room layout, not injected overrides. Room-map refresh creates replacement layout arrays instead of silently modifying a registered array.

Verification on combined review base `fc1ec71`: all 10 authored islands, 50,000 collision points (random/near solids, multiple radii), 3,000 full seeded NPC manager updates compared exact complete NPC state against linear arrays, including day→night worker switch. Separate collision chain crossing cells, small-prop skip, unsupported radius fallback, and real local room lifecycle/injected override tests. Three focused tests passed; no browser.

Manual local synthetic benchmark (`bun scripts/benchmark-npc-colliders.mjs`, from repo root): alternating runs, point loop 7 medians, complete NPC update 5 medians of 220 updates. No rendering or network timing, not measured FPS.

| Authored world | Colliders | Full NPC update linear → indexed |
| --- | ---: | ---: |
| Rust Harbor | 698 | 1.665 → 0.308 ms (~81% lower) |
| Vice Key | 256 | 0.326 → 0.142 ms (~56% lower) |
| Coral Heights | 83 | 0.0771 → 0.0535 ms (~31%) |
| Mangrove Bay | 92 | 0.0284 → 0.0226 ms (~20%) |
| Pelican Strip | 72 | 0.0216 → 0.0234 ms (+0.0018 ms) |

Small-array fallback islands remained near baseline (all under 0.017 ms/update in this run). The isolated collision resolver in Rust Harbor and Vice Key improved from 3.590→0.354 and 1.344→0.461 microseconds/call respectively. Actual player count, NPC population, machine, and world state affect runtime; this does not promise a production FPS change.
