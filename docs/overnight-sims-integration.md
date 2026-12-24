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
