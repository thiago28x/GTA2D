# MMO Economy and Online Features: Phased Implementation Plan

## 1. Purpose and scope

Plan the progression from the current small-room multiplayer driving prototype to a persistent online game economy with jobs, property, player markets, rare vehicles, social play, events, leaderboards, and supporting services. This is a design document only.

The order prioritizes trust and persistence before adding valuable items or scarce markets. Money, cars, houses, and rankings are only meaningful if the server can apply transactions atomically, recover state after crashes, and reject client-made claims.

## 2. Current baseline

- Bun JavaScript server with WebSockets and `GameRoom`; default room cap is 25.
- `server/db/schema.sql` has players, inventory, an economy ledger with idempotency keys, and mission progress.
- `server/db/store.js` supports PostgreSQL and an in-memory fallback. Economy transactions currently move money and a generic inventory item, but there are no accounts, owned vehicles, properties, orders, or marketplace records.
- Server owns connected player-car movement and nearby player snapshots. Persistent game services should remain outside the high-frequency movement loop.
- There are mission plans and a current mission implementation brief; missions/jobs can be an early money source.
- The worktree also contains uncommitted on-foot and enter/exit vehicle work. Treat it as an in-progress dependency; verify its eventual multiplayer/persistence contract before connecting it to commerce.

## 3. Product and economy rules

Set these rules in configuration/content before implementing individual shops:

1. **Currency:** use integer minor units (whole credits) in persistence and protocol. Never use floating point for balances or prices. Define a safe maximum balance and validate it at every write.
2. **Sources and sinks:** every repeatable source has a rate limit and intended average payout; every major sink has a price range and purpose. Avoid adding sources without modeling inflation.
3. **Ownership:** every tradable vehicle/property has one server-owned record and one current owner. Display names and client meshes are not proof of ownership.
4. **Scarcity:** limited supplies have a fixed quantity, release window, eligibility policy, and a written decision on whether resale is allowed. Do not imply scarcity with an unlimited catalog item.
5. **No real-money value:** this plan assumes earnable in-game credits and no cash-out or real-money trading.
6. **Fairness:** rankings distinguish lifetime wealth from spendable cash and explain what is counted. Provide non-wealth progression so the richest-player board is not the only status system.
7. **Room/world model:** persistent accounts and ownership are global; moment-to-moment entities are room-owned. Shops and transactions are global services, not tied to a specific room process.

### Economy accounting model

Use a double-entry style transaction record for meaningful transfers. Each transaction has a unique idempotency key, type, actor, counterparties/accounts, amount, asset IDs, timestamp, and structured reason metadata. For currency changes, record both sides (player and system sink/source, or both players) in one database transaction. Keep the existing economy ledger concept but evolve it so audits can reconstruct balance changes and trades; a single delta row is not sufficient for player-to-player transfers or refunds.

Every command follows this sequence: authenticate player identity from the socket; validate payload and request key; load/lock relevant records; check eligibility, price, stock, and ownership; apply all balance and asset changes atomically; insert immutable transaction records; return authoritative resulting state. Retries with the same key return the original result. A different key cannot repeat the same one-time operation.

## 4. Phases at a glance

| Phase | Outcome | Features |
|---|---|---|
| 1. Economy foundation | Safe persistent credits and auditability | Transaction service, ledger, account/balance reads, idempotency, admin observability, baseline anti-exploit rules |
| 2. Earn/spend loop | Players can earn and spend on basic services | Jobs/missions payouts, repair/refuel/customization sinks, starter dealerships and owned cars/garages |
| 3. Rankings and social identity | Persistent competition and groups | Cash/net-worth leaderboard, friends, crews, chat improvements, reputation/status |
| 4. Property ownership | Players can buy/sell homes and store vehicles | Real-estate catalog, ownership, listing/resale, rent/visits, house/garage access and customization |
| 5. Player trading and auctions | Safe market between players | Vehicle/item listings, escrow, offers, auctions, fees, trade history and dispute tools |
| 6. Limited releases and collections | Scarce collectible vehicles with fair rules | Inventory-controlled drops, event availability, collection records, transparent supply and resale policy |
| 7. Businesses and shared events | Richer sources/sinks and recurring community play | Player businesses/services, races, car shows, scavenger hunts, delivery events, seasonal programs |
| 8. Scale and live operations | Durable global economy across rooms | Multi-room coordination, sharding/caching as justified, analytics, economy tuning, operational controls |

Phases are ordered by dependency. The first playable release should stop after Phase 2 unless testing shows the trust, retention, and support needs are ready for marketplaces.

## 5. Detailed implementation phases

### Phase 1 — Economy foundation (essential)

**Goal:** all valuable state changes become server-authoritative, atomic, retry-safe, and inspectable.

#### Product decisions

- Initial starting balance and balance cap.
- Whether balances can be negative (recommended: never).
- Supported reasons for creating/destroying currency.
- Refund policy and whether support staff can adjust balances.
- How the in-memory fallback behaves: development-only with a visible warning; never represent it as durable persistence.

#### Data/service work

- Define domain service boundary for economy commands, separate from WebSocket handlers, `GameRoom`, and SQL adapter details.
- Evolve schema for accounts/ledger transactions and transaction entries; add unique idempotency constraints and indexes for player history and leaderboard queries.
- Add a persistent balance read path and transaction history page/API response shape.
- Use database transactions and row locking for all balance changes. Define consistent lock order for multi-player transactions to avoid deadlocks.
- Make MemoryStore enforce the same validation/idempotency semantics as PostgreSQL. Add a durable-mode guard for features requiring persistence.
- Add immutable audit metadata: source system, source event ID, room ID when relevant, and a compact reason code. Never trust a client-supplied payout amount.
- Add operator-only, audited adjustment mechanism for recovery, with actor/reason and explicit limits.

#### Protocol and security

- Socket identity is the player identity; never accept player ID or balance as authoritative request fields.
- Commands carry request IDs and versioned payloads, with length/rate limits.
- Define success and error contracts: current balance, transaction ID, replay indicator, and stable error codes.
- Rate limit expensive or repeatable actions; log suspicious failures without logging secrets.

#### Acceptance criteria

- Concurrent purchases cannot overspend one balance.
- Retrying a completed command cannot duplicate money/assets.
- A crash cannot leave a balance changed without its ledger record or vice versa.
- Every balance can be explained by its transaction history.
- PostgreSQL and MemoryStore return equivalent results for the supported domain rules.

### Phase 2 — Earn/spend loop, owned cars, and garages

**Current balance rules:** [MMO economy balance](mmo-economy-balance.md) governs prices, job pacing, cash faucets/sinks and the Admin Economy dashboard. New content should follow the same scale.

**Goal:** establish repeatable play that earns credits and useful sinks that remove them.

#### Money sources

- Pay mission/job rewards only after server validates completion, elapsed time, route/objective, and reward eligibility.
- Start with delivery, taxi, race, and simple service jobs using existing mission framework where possible.
- Give each reward a server-generated source event ID so reconnects and duplicate completion messages are idempotent.
- Add daily/weekly limits only where needed; avoid arbitrary caps that punish ordinary play.
- Define beginner grants separately from repeatable income and document whether they can be transferred.

#### Money sinks and services

- Repair and maintenance, paint/customization, garage expansion, and service fees.
- Add price bands and expected earning time for each purchase, using a tuning sheet.
- Show price and ownership outcome before confirming. Avoid hidden fees.

#### Vehicle ownership

- Create a stable vehicle catalog with model ID, acquisition price, tier, availability, customization slots, and resale eligibility.
- Persist owned vehicle instances by unique ID: owner, model, state/condition, acquisition source, and timestamps. A model selection in `players.vehicle_model` is not enough for a garage inventory.
- Add dealership inventory and authoritative buy/sell operations. Purchase atomically deducts funds and grants the vehicle; selling atomically removes/transfers it and credits the agreed amount.
- Define whether a player may own duplicates, how active/spawned vehicle state is stored, and what happens when disconnecting while driving.
- Build garage UI: owned list, select/spawn, store, basic info, and server-confirmed balance.
- Keep vehicle simulation and ownership separate: a rendered/traffic vehicle is not an owned asset until server records say so.

#### Acceptance criteria

- A player can complete at least one repeatable job, receive one reward, buy a starter car, store/retrieve it, and sell it under the published rules.
- Rewards and purchases survive reconnect/restart with PostgreSQL.
- No client can choose its reward amount, create a vehicle ID, or purchase below catalog price.

### Phase 3 — Leaderboards, friends, crews, and status

**Goal:** add durable competition/social identity without exposing private account details or making a single ranking the only progression.

#### Leaderboards

- Provide **cash** (spendable balance) and **net worth** (cash plus defined valuation of eligible owned assets) as separate boards. Do not add balances and asset prices without a clear valuation rule.
- Initial views: all-time and weekly earned credits; all-time net worth may follow once asset valuation is stable.
- Use a server query with indexes and pagination; return rank, public player display name, score, and a stable player identifier only if that is intended to be public.
- Snapshot weekly winners at a season boundary so later asset sales do not rewrite historical results.
- Define privacy/opt-out and moderation behavior for display names.
- Protect boards from transfers or purchases manipulating scores. Weekly earned credits count eligible positive source transactions, not peer transfers. Net worth should exclude temporary escrowed assets and define limited-item pricing conservatively.

#### Social identity

- Add friend requests/acceptance, block/mute, and online status privacy.
- Add crews with owner/officer/member roles, invitations, membership limits, and audit history.
- Add crew identity (name, tag, colors) with reserved-word and impersonation checks.
- Extend chat with channels (local, crew, direct), message rate limits, mute/block enforcement, and report/moderation hooks.
- Add milestones, titles, and collections so new players can gain recognition without being wealthy.

#### Acceptance criteria

- Scores are derived from server data, paginated, stable within a published refresh interval, and unaffected by failed/duplicate transactions.
- Users can block a player and no longer receive that player’s direct social actions.

### Phase 4 — Houses and player property

**Current v1 design:** [Housing ownership, HEAT and personal garages](housing-ownership-plan.md) records the confirmed 2026-12-22 decisions and concrete integration/testing plan. Follow it where this earlier general roadmap leaves ownership, progression, and release scope open. Purchases remain disabled.

**Goal:** buy, sell, visit, and manage persistent properties safely.

#### Property model

- Catalog each property with stable ID, map location/interior type, price, ownership limits, garage capacity, upkeep, visit rules, and sale eligibility.
- Separate a **property definition** from a **property instance/ownership record**. Store owner, acquisition price/source, acquired time, customization state, and listing/occupancy state.
- Decide whether properties are unique plots or repeatable interiors/instances. For unique plots, enforce one owner with a database uniqueness constraint. For instanced housing, define capacity and address assignment.
- Define whether players may own multiple homes and whether one is marked primary.

#### Transactions and lifecycle

- Purchase locks the property and buyer balance; if unavailable or funds insufficient, nothing changes.
- Sale to system returns a disclosed fraction or a published market quote; player-to-player sale is deferred to Phase 5.
- Add property taxes/upkeep only if gameplay benefits outweigh the chore; disclose schedule and grace period. Define delinquency and forfeiture safeguards.
- Add visit permissions: owner, crew/friends, invite-only, public. Apply permissions server-side to doors/interior transitions.
- Add home decoration through a bounded, allowlisted catalog with placement limits and persisted data.
- Add garages and capacity expansion using owned vehicle IDs; prevent simultaneous spawning in different rooms.

#### Acceptance criteria

- Concurrent attempts cannot buy the same unique plot twice.
- Ownership, permissions, garage contents, and allowed decor persist.
- A player can tour a property before purchase without receiving write access.

### Phase 5 — Player-to-player trading and auctions

**Goal:** enable player-set prices without trust gaps, duplication, or race-condition losses.

#### Trading scope

- Begin with fixed-price listings for eligible vehicles and selected tradable items; add offers and auctions only after the listing flow is reliable.
- Seller lists an owned eligible asset. Listing moves it into escrow or marks it unavailable to every other system.
- Buyer acceptance is one atomic transaction: debit buyer, credit seller net of fee, transfer asset, close listing, write ledger entries and immutable trade record.
- Add listing expiration, cancellation, price edits, purchase contention rules, minimum/maximum prices, and market fee sinks.
- Support car offers/bundles in a later subphase; keep trade operations bounded and simple initially.
- Never allow a vehicle to be driven, sold to a dealer, listed twice, or transferred while escrowed.

#### Auctions and protections

- Define bid increments, reserve/minimum price, end-time behavior, extension policy against last-second bids, and winner payment failure behavior.
- Reserve or escrow funds for active bids, and release on outbid/cancel/end according to a deterministic rule.
- Maintain trade receipts and a support resolution flow. The server does not reverse completed trades automatically except through an audited compensating transaction.
- Add anti-scam UI: show exact item IDs/models, condition, seller identity, total cost, and confirmation summary.

#### Acceptance criteria

- Competing buyers produce exactly one successful transfer.
- Disconnect/retry at every step cannot lose both currency and asset or duplicate either.
- Listing status, escrow, funds, and ledger agree after restart and reconciliation.

### Phase 6 — Rare limited cars and collections

**Goal:** run transparent limited releases and make collectible ownership meaningful.

#### Drop definitions

- Each release has a stable drop ID, vehicle model/variant, start/end time, fixed global supply, per-player limit, price, eligibility, and resale/trade restrictions.
- The server owns stock counts and grants serial numbers/unique instance IDs. Enforce stock and per-player caps transactionally under concurrency.
- Display supply remaining, availability window, purchase rules, and whether the vehicle can be resold before purchase.
- Use predictable UTC release times and graceful behavior when the store is unavailable. Avoid randomized paid loot mechanics.
- Define whether stock is account-global or room-independent. It should be global across rooms.

#### Fairness and status

- Add release events, catalog/archive pages, ownership provenance (release/season), and collection milestones.
- Avoid leaderboard net-worth manipulation from speculative scarcity pricing; limited vehicle valuations should use documented fixed/market values or be excluded.
- Define duplicate ownership and transfer caps. If trading is permitted, preserve provenance and publicly documented supply; never mint new copies during a transfer.
- Add make-good/refund rules for server failures during a drop.

#### Acceptance criteria

- Total grants never exceed supply, even under simultaneous purchases across rooms/processes.
- Every unit can be traced to a release and transfer history.
- Client clock changes cannot alter release eligibility.

### Phase 7 — Businesses and recurring shared events

**Goal:** expand money-making and spending into social activities with predictable, balanced rewards.

#### Jobs and businesses

- Add player businesses as a later progression layer: purchase/license, operating costs, allowed services, staff roles, and transaction logs.
- Start with bounded asynchronous businesses (shops, repair services, vehicle rental) rather than simulating every employee/stock item in real time.
- Define taxes/fees as sinks, business revenue accounting, owner payout schedules, and offline production caps.
- Prevent self-dealing reward loops and transactions that convert credits between alts.

#### Events

- Race playlists, delivery competitions, scavenger hunts, car shows, and seasonal events.
- Server creates event instances with start/end, eligible participants, scoring rules, prizes, and duplicate-entry restrictions.
- Validate race checkpoints/times and event completion server-side; reward from fixed prize budgets or controlled prize pools.
- Car shows may reward judges/community votes and cosmetics rather than large money payouts.
- Events should work across room boundaries where practical; define whether parties/crews stay together when moved.

#### Acceptance criteria

- Event results and rewards are deterministic and auditable.
- Reward budgets and expected earning rates fit the economy tuning model.
- A player cannot claim the same completion in multiple rooms or reconnects.

### Phase 8 — Scale, operations, and live tuning

**Goal:** operate the global economy reliably as rooms and active population grow.

- Keep PostgreSQL as durable source of truth. Add Redis only when there is a measured need for cross-process presence, queues, or cache; do not make it the sole owner of valuable state.
- Use global transaction APIs for assets and currency so room processes cannot make independent decisions about ownership.
- Add job/outbox patterns for notifications and leaderboard refreshes; database commit is the source of truth, asynchronous work is retryable.
- Add indexes, archival/retention policy for old ledger details, backups, restore drills, schema migration process, and integrity checks.
- Add dashboards/alerts for currency creation/destruction, wealth distribution, transaction failures, duplicate request attempts, rare stock, market volume, and service latency.
- Add feature flags and versioned content for price/reward changes. Record effective dates and preserve old transaction facts.
- Provide support tools for player history lookup, asset ownership trace, refunds/adjustments, and suspicious activity review with role-based access and audit logs.
- Load test transaction concurrency and game server load separately; the current 25-player room target is not evidence that the whole global economy can handle a larger population.

## 6. Suggested domain/data map

Names are illustrative; schema should follow agreed migration conventions.

- `players`: public profile and identity metadata; remove `money` as the only accounting authority once ledger accounts are introduced, or maintain it as a transactionally updated cached balance.
- `economy_accounts`: player/system account balances by currency.
- `economy_transactions` and `economy_entries`: immutable transaction headers and balanced entries, with unique idempotency key.
- `vehicle_catalog`: static/admin-managed definitions and availability metadata.
- `owned_vehicles`: unique instance ID, owner, model, condition/customization, acquisition provenance, active/escrow status.
- `properties`: property definitions and availability type.
- `owned_properties`: owner, definition, state, permissions, acquisition details.
- `market_listings`, `market_offers`, `auction_bids`: stateful market operations with constraints and escrow references.
- `limited_drops`, `drop_inventory` or serial allocation records: global stock, limits, and per-player purchase counts.
- `friends`, `blocks`, `crews`, `crew_members`: social relationships and role state.
- `leaderboard_snapshots`: immutable period results and season metadata.
- `businesses`, `business_transactions`, `events`, `event_entries`, `event_results`: later-phase features.

Add foreign keys, uniqueness constraints, check constraints, and useful indexes at the database layer. Keep JSON metadata for extensible non-critical details, not for fields that need uniqueness, filtering, or concurrency control.

## 7. API and module boundaries

Future implementation should separate these responsibilities:

1. **Transport handlers:** decode, validate envelope, identify socket player, rate limit, call a domain service, send response.
2. **Domain services:** `EconomyService`, `VehicleOwnershipService`, `PropertyService`, `MarketService`, `LeaderboardService`, `SocialService`, `EventService`; these own business rules and transaction boundaries.
3. **Store/repositories:** SQL reads/writes with explicit transaction APIs; MemoryStore mirrors domain behavior for development.
4. **Catalog/content:** server-owned prices, availability, reward definitions, eligibility, and limits. Client may cache for display but cannot decide.
5. **Game room:** high-frequency movement and proximity. It emits validated game events to persistent services but does not hold durable balances or market stock.
6. **Client UI:** request action, show pending state, then render server result. Never optimistically grant an item or show a balance as final before authoritative response.

## 8. Protocol principles

- Version every command and response family; preserve compatibility or reject old clients clearly.
- Use request IDs/idempotency keys for buys, sells, reward claims, listings, bids, and event completion.
- Use stable error codes such as `INSUFFICIENT_FUNDS`, `NOT_OWNER`, `OUT_OF_STOCK`, `LISTING_CLOSED`, `ALREADY_CLAIMED`, and `PERSISTENCE_REQUIRED`.
- Keep catalog/leaderboard responses paginated and bounded. Avoid sending full transaction histories or all listings in one message.
- For long-lived operations, return operation/listing/auction IDs and let clients refresh/query state after reconnect.
- Do not broadcast private balance or inventory data to nearby players. Public leaderboard fields must be explicit.

## 9. Economy balancing worksheet

Maintain a versioned table for each activity and asset:

| Category | Record |
|---|---|
| Income source | Expected credits/hour, skill/time variance, daily cap if any, exploit surface |
| Currency sink | Price, target time-to-afford, recurrence, whether optional or required |
| Vehicle | Acquisition price, repair cost, resale fraction, rarity, supply, trade eligibility |
| Property | Price, garage capacity, upkeep if any, expected utility, resale rule |
| Event reward | Prize budget, number of winners, repeatability, anti-collusion measures |
| Limited release | Total supply, per-player cap, price, dates, refund rule, transfer rule |

Review net currency creation weekly during early testing. A healthy economy does not require every player to earn the same amount, but large imbalances and unbounded repeatable sources must be corrected before public releases.

## 10. Cross-cutting abuse, moderation, and recovery

- Treat all client payloads as requests, not facts. Validate server-side with catalog and entity state.
- Apply per-player action throttles, global caps, replay protection, and reasonable bounds on prices, quantities, text, and IDs.
- Track suspicious patterns (rapid reward claims, high-frequency transfers, coordinated drop buying, repeated failed bids) for review; avoid automatic bans based only on one signal.
- Support block/report tools before expanding direct messages or player businesses.
- Use compensating ledger transactions for corrections. Never edit historical ledger rows to hide a correction.
- Run scheduled consistency checks: account balances vs entries, owned asset uniqueness, escrow vs listings, limited supply vs grants, and leaderboard snapshot inputs.
- Define maintenance windows and degraded behavior. If durable storage is unavailable, disable purchases/rewards/trades rather than accepting changes in memory and losing them later.
- Back up PostgreSQL and test restoring to a separate environment before enabling high-value trades or limited releases.

## 11. Rollout gates

Do not open the next phase to production until its exit checks pass:

1. **Phase 1:** transaction concurrency/idempotency and backup recovery verified.
2. **Phase 2:** job payouts and dealer purchases survive restart; source/sink balance understood.
3. **Phase 3:** leaderboard definitions, privacy, pagination, and moderation policy published.
4. **Phase 4:** property uniqueness/permissions and purchase recovery verified.
5. **Phase 5:** escrow and competing purchases pass failure/restart scenarios; support tools exist.
6. **Phase 6:** global stock concurrency and refund process proven before announcing a drop.
7. **Phase 7:** event reward budget, result validation, and anti-repeat behavior established.
8. **Phase 8:** measured load, monitoring, incident response, and data recovery support the target population.

## 12. Later implementation verification plan

This document does not run or add tests. During implementation, verify at least:

- Economy transactions: insufficient funds, concurrent spends, retry after success, retry after timeout, invalid quantities, idempotency collision, SQL rollback, and MemoryStore parity.
- Reward grants: server validation, duplicate event, reconnect, replay, and rate limits.
- Vehicle/property purchases: concurrent buyers, unique ownership, sale restrictions, active vehicle, escrow, and restart recovery.
- Leaderboards: exact definitions, pagination ties, weekly boundary, privacy, and transfers excluded from earned-credit totals.
- Markets: two buyers race, seller cancels during purchase, listing expires, escrow release, refund, disconnect, and database failure.
- Limited drops: simultaneous purchases across processes, per-account limit, stock exhaustion, clock manipulation, and make-good path.
- Social/events: blocks, role permissions, duplicate invitations, event reconnect, result replay, and reward claiming once.
- Operational: restore backup, reconcile ledgers/assets, disable commerce during storage outage, and inspect audit trail.

## 13. Recommended initial release boundary

Ship Phase 1 and a small Phase 2 slice first: durable credits, a few validated jobs, basic repair/customization sinks, and a starter dealership/garage. Add leaderboards after source transactions are trustworthy. Add property before open player trading if it is a major identity feature. Do not launch rare limited cars or open auctions until escrow, support, audit history, and global stock allocation have passed concurrency and recovery checks.
