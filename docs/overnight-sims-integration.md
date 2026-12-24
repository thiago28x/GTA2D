# Overnight living islands and home life

Work window: 24 Dec 2026, 02:01–05:01 BRT. Integration base: `993a52f8` (`origin/dev`). Production v22 is not part of this experiment. The items/RPG track is being developed separately; this effort must not introduce duplicate items, reward sources, or inventory contracts.

## Acceptance and critique checklist

- Island life: actual Map 1, 2, and 3 map geometry and roles drive distinct opportunities; a new or moved map object should not need a separate quest script. NPCs should perform occasional short, characterful routines, not constantly animate or suddenly appear next to a player. Retain naturally authored actor populations and avoid extra mobile draw/CPU pressure. Scene types should have sensible priorities and bounded duration; area navigation, mission NPCs, companions, and nearby danger must still work. Use locale-appropriate labels and dialogue.
- Characterful without repetitive chatter: cute, mundane, slightly edgy, or comic situations should emerge from recognizable existing props and body motions. Avoid flooding the dialogue box. A player doesn't have to experience everything in one visit.
- Home life: an existing trusted adult contact can accept an invitation to an owned home; visit belongs to the same persistent contact and player-specific interior. Arrival, autonomous interaction, direct interaction, departure, region/interior transitions, disconnect, mission/party protection, and unavailable homes must have reliable semantics.
- Furniture: derive usable interaction anchors from existing interior props and geometry, rather than a duplicate hand-authored layout or teleporting through walls. A guest should approach, face and use furniture with readable animations, dwell and move on. Avoid clipping, collision, repeated animation loops, reserved seating conflicts and unavailable routes. Use fallback when a room doesn't contain the appropriate fixture.
- Storage: use existing item definitions and inventory ownership/transactions. A fridge is an optional furniture storage destination with explicit allowed existing item categories, not a source of complimentary duplicate goods. Don't introduce new item IDs or remodel the economy. Keep a clear integration seam if the separate RPG/item work changes the ledger later.
- Cleanup: no live data, deployment, or changes to authored map JSON unless evidence requires it. Test through disposable local memory/PostgreSQL only; describe anything not actually visually played.

## Baseline regression checks

On the cloud integration checkout, 41 tests across authored population, NPC manager, home interiors, transitions, sale signs and related tests passed (3,090 assertions in the combined first run; three DB cases could initially not start because the embedded Postgres package's postinstall symlinks hadn't been hydrated). After running the existing package symlink hydration in ignored `node_modules`, all three disposable Postgres integration tests (`housing-flow`, `companion-multiplayer`, `companion-flow`) passed (230 assertions). No live database used. These baseline outcomes are recorded to distinguish future regressions from an environment setup failure.

## Integration and handoff

Pending branch implementations. Do not treat the acceptance list as a list of shipped features. Record exact commits, tests, concrete limitations and remaining manual review here after integration.

### First integration checkpoint

Merged the home visitor milestone `5ac7c3d` and island activity milestone `1566c53` into the isolated branch without conflicts. The combined suite (13 test files, including home, ambient, housing and companion flows) passed 58 tests / 9,123 assertions, including disposable-Postgres transactions. In a pure renderer-free workload, 30 private guests over 420 simulated seconds each attempted 6–11 distinct activity types per visit, with 12 unique activity types overall and no premature departures. Combined per-step p50 was ~0.0012 ms and p95 ~0.12 ms; one maximum of 51.4 ms means cold path/GC timing still deserves scrutiny. This is not a client FPS or a full server-tick measure.

The first pass includes private trusted guests and actual fixture-derived actions, and reuse of existing outdoor NPCs instead of adding a new population. Further rendering and storage integration, island diversity, and critique are ongoing.

### Second integration checkpoint

Merged home renderer `15d9eae`, storage `302cf0e`, invite discovery `9eb8605`, and island critique `7e43cee`. The home worker's render rig sweep covered 4,416 poses across four bodies after correcting forward hand clearance. Fridges are real, owner-scoped eight-stack cold storage compartments, with atomic moves and idempotency in the existing bag/ledger, independent of the guest's cosmetic actions. Existing stackable fruit/honeycomb fit; current instant-use shop juice is not a bag item. The existing catalog is unchanged. The migration uses a distinct filename (`023_sims_home_fridge.sql`) to coexist with the separate items/RPG track.

The combined 15-file test pass had 66 tests / 9,932 assertions, then a targeted five-file rerun after the invitation guidance change passed 12 tests / 5,521 assertions. The production-target browser bundle compiled; no live deployment or live save was used. Two same-address, different-account home guests have private per-visit rendering identities; the real WebSocket/disposable-Postgres test verifies inventory storage and restart persistence. Island critique corrected water-facing fishing, night-shift coverage, paired gestures and bounded site reservations.

### Third integration checkpoint: appearance and shared renderer

Merged `2fb5332` (guest requests and owner-priority fridge yield) and `230799d` (world/interior browse polish, replay selector). The single `interior-people.js` merge conflict was resolved by retaining both independent pose handlers and both resource cleanup paths. A new cross-feature test creates an actual grocery resident, renders and disposes their sample, then creates a private trailer guest and verifies their book is attached/disposed correctly. The combined 21-file regression passed **98 tests / 18,734 assertions**, including both new visual-pose and actor cleanup tests, disposable PostgreSQL, existing garage/housing, companion dates, authored populations, beach/night behaviors and snapshot compatibility.

Staged WebGL contact sheets used actual models rather than generated mockups. Independent visual critique found that lantern/coin gestures needed clearer props, and one viewpoint partially obscured the fridge and range. The workers improved the warm lantern, coin arc, bobber, seated hands, glove/hand clearance and continue revising pose legibility. Screenshots are staging evidence, not proof of every live navigation or multiplayer path. The developer NPC Studio selector is a low-friction way to preview rare world poses; game-world scarcity remains unchanged.

An actual isolated Chromium gameplay boot at the third combined checkpoint loaded `game.html?offline=1` in Vice Key, reached 100% / “Welcome to Turbo Vice,” rendered the world/HUD, and recorded zero uncaught runtime exceptions or failed resource loads. The server used memory mode with an ephemeral browser profile and no live data. This is a real boot smoke, not a complete visual garage/guest playthrough.

### Fourth integration checkpoint: real seating, accessory cleanup, and adversarial visits

Merged `4a2a51c`, `fa0c4b2`, `8e8b13b`, and `2bb04e3`. Existing Rust Harbor bench geometry now exposes verified seat heights and reserved front/seat anchors; the staged bench renderer review shows feet and hips at actual slat height. Guest-held items temporarily hide during an overriding emote, the accessory and shopper cleanup paths remain independent, and the fridge's door settles when the guest finishes. Repeated arrival, blocked doorway, interrupted mission, stale route, duplicate invitation, reentry and detached-guest fixture cases were covered. An independent focused 10-file integrated check passed 50 tests / 13,271 assertions before the lifecycle refinements; the four-file lifecycle/renderer check afterward passed 17 tests / 3,758 assertions.

Added `scripts/audit-home-life.mjs` for repeatable two-minute visits under adversarial host movement and conversation pauses. Default seed (54 combinations, nine owned layout types × six personalities) and `--day-night --seed=42` (108 combinations) both reported zero invalid floor positions, premature terminations, no-action visits or departure timeouts. Each observed 3–6 distinct activities per visit (median 5); last departure stayed within the designed 13-second fallback. The script prints per-personality counts and isolated CPU timing, not live FPS. Its deterministic checks should stay useful as new furniture and routines are added.

### Existing-save upgrade audit

Added `scripts/audit-sims-upgrade.mjs --baseline=/path/to/old/checkout`, which creates its own disposable PostgreSQL database, boots the previous checkout, signs up a test user, buys a home and a garage car, records a trusted saved contact and seeds two existing fruit items. It then closes the old server, boots the integrated code on the same disposable database and reconnects the old token. Tested against `993a52f8` → `346f1cf`: the deed ID, balance, capacity, car ID/model/garage/status/paint, relationship state and bag contents were unchanged. A real WebSocket fridge transaction then stored one existing mango, and the same trusted contact successfully became a private home guest with unchanged relationship. No real-player data or production environment was used.

### One-hour self-critique after the furniture and routine expansion

The standalone visit audit now distinguishes a guest walking to a real doorway from the 13-second emergency removal. On `c4b97f6` plus the first departure-routing correction, seeds 0, 1, 17, 42 and 101 each passed all 108 day/night-personality-layout cases. Seed 2027 had one Jacaranda/competitor/day fallback removal (647 real doorway departures of 648 overall); it was handed back to the home worker for a route-level fix. This is a quality issue, not an inventory or save failure. Do not count an emergency removal as successful choreographed departure.

Actual isolated Chromium boots on Vice Key, Mangrove Bay and Rust Harbor reached 100%, rendered their distinct world and HUD, and had zero uncaught exceptions/failed network loads in these samples. A small alternating cold Rust Harbor test, 1280×720, local memory server with fresh browser profiles, measured 6.27/5.89 s on the base and 5.80/6.11 s on the integrated checkpoint; this is a boot sanity check under shared cloud load, not a statistically significant FPS/latency claim. The comparable unminified Bun browser bundle grew from 6,384,534 to 6,562,173 bytes (~2.8%). The real static game serves its module graph separately, so these are source bundle figures rather than measured transfer bytes.

### Integrated seating, catalog resilience, and real room geometry checkpoint

Merged the home guest's real-doorway egress correction (`cc7d8f1`), host seating (`19794eb`), preservation of stored items across future catalog reclassification (`9ff7ad1`), and visit-scoped seat/fridge cleanup (`4f027af`). Merged the island worker's paired bench seating (`8252412`), rare-scene stage priority and validated immutable geometry reuse (`8390ce5`), retaining per-room NPC and reservation state. The merge was conflict-free (`965c301`). The shell deployment is not involved; the independent item/RPG catalog is unchanged.

A focused integration suite of actual home and ambient behavior, home interior geometry, private visit WebSocket/PG flows, seating, cold storage, companion dating and existing housing passed **74 tests / 13,557 assertions** in 20.23 seconds. This includes disposable PostgreSQL (no live data). The preceding seat/fridge-only integrated checkpoint at `417daa5` passed 40 tests / 5,900 assertions. The workers are continuing real Chromium playthrough critique rather than counting staged model previews as live interaction proof.

A separate map-editor revision/recovery run after merging `ec942f1` passed 26 tests / 1,342 assertions, including real disposable editor saves invalidating shared geometry without sharing room state. The earlier island broad-regression run exposed 15 failures; 13 reproduced on the unchanged baseline. The remaining vehicle visual lifecycle/real WebSocket ownership tests were rerun in isolation on both baseline and current integration: 11/11 passed on each. These observations do not establish that the entire suite is green; they distinguish baseline or transient suite failures from targeted new-feature verification.
