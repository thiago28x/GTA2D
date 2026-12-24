# Incremental collecting V1

Work on feature/collection-progression only. Keep this isolated from dev and production. The earlier collecting-system-plan is background. Skip quests, NPCs, stories, dates, location history, trading, cooking and payments.

## Current checkpoint

Shared rules and focused unit tests only. No active gameplay changes yet. Costs, XP thresholds and effect sizes are provisional. Run DATABASE_URL="" bun test server/test/collection-progression.test.js.

## Integration order and acceptance criteria

1. Add persistent player discoveries, XP, ranks and window counters to memory and database stores. Bootstrap from inventory and existing flamingo flags once. Preserve discoveries permanently after spending. Award first-find XP once inside the pickup transaction. Allow conversion of spare quantities for XP so a full 12-slot bag always has a way out. Confirm last-copy spending. Never let purchased honeycomb generate unlimited XP.
2. Use a six-hour UTC featured pool per habitat. Keep common supplies available between changes. Vary eligible species so one five-minute sweep cannot finish the book. Separate pool selection from replenishment so a busy room cannot empty for six hours. Keep current clearance and player proximity safeguards. Limit rare grants per account per window across reconnects, rooms and restarts. Verify coverage over a simulated week.
3. Add authenticated upgrade and XP conversion actions. Lock the account, check idempotency key and expected rank, recompute costs from server inventory, debit and award atomically. Return authoritative balances and ranks. Preserve existing flamingo milestone flags and wallet. Test duplicate requests, concurrent pickup and spend, stale state, restart, rollback and invalid quantities.
4. Apply capacity at every inventory grant and in bag UI. Apply endurance, swimming and acceleration in authoritative simulation and prediction. Check for actual stamina support before exposing endurance. Use bounded relative rare bonus for personal rolls only. Extend detection with visible hints while respecting nearby spawn protection. Verify each effect against rank zero and cap. Never require a limited item to progress.
5. Expand the bag into mobile and desktop Inventory, Compendium and Upgrades tabs. Show owned quantities, rarity, locked silhouettes, category completion, XP progress, next pool countdown, current and next effect, missing ingredients and alternate uses. Translate EN, PT-BR, ES, IT. Support touch, keyboard, close and input restoration.
6. Audit all playable materials for at least two spending choices, including duplicate XP. Add overlapping recipes where most needed. Verify high ranks can be afforded within attainable bag capacity and flamingo limits. Playtest early progression, full bag recovery and reconnect on isolated local data. Record tests and remaining issues before handoff.
