# Economy balance (Map 1, 2026-12-22)

When adding or changing prices, rewards, cars, houses or transactions, use [the economy balance guide](../../docs/mmo-economy-balance.md) and Admin → Economy, not a separate set of arbitrary numbers.

- The current repeatable benchmark is $400 per successful Alvarez taxi fare. Design new offers in gross fare equivalents and check net savings after normal expenses; do not equate logins with play sessions.
- Car-model `price` is an appraisal; actual cash dealer pricing uses `vehicleRetailPrice()` in `shared/economy-balance.js`. Keep edit-time estimates distinct from real sale eligibility. New high-end cars get progressively more expensive, not a flat sticker.
- Existing public capacity and affordable cash-only homes are the free utility path. Premium homes require game cash + earnable HEAT; no cash-to-HEAT or USD-to-cash conversion.
- Use the same authoritative price on the server and client; validate stale quotes, insufficiency, concurrency, retry and restart. Do not mint money on a cancel/refund; transfers and escrow are not faucets.
- Add each new actual cash source/sink to the aggregate economy dashboard and classify its ledger reason in `server/services/economy-flow.js`. Add tests; don't reprice all content to compensate for one outlier. No live/production financial changes without review.
