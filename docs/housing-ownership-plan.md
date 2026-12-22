# Housing ownership, HEAT and personal garages

**Status:** Implementation authorized for dev and local playtest on 2026-12-22. Production purchases remain disabled until manual playtest and separate deployment approval. The design below distinguishes confirmed decisions, the pre-implementation baseline and hypotheses from actual implementation.

**Decisions confirmed:** 2026-12-22. Initial scope: Map 1 (Vice Key). The model catalog remains available for browsing across all regions.

## 1. Agreed design

- **No real-money-only houses.** Entry-level trailers and modest homes must be obtainable through gameplay cash alone. Premium homes require cash **plus** HEAT, but players can earn HEAT without paying real money. Paying speeds up access to prestige homes; it must not be the only way to get a practical two-bay garage.
- **Multiple homes.** Players can buy and retain several properties. Vehicle capacity is additive across owned properties. Do not replace or automatically sell a previous home when buying another.
- **First purchased trailer:** target affordability after 4–6 substantial play sessions for a reasonably active free player, beyond the story-reward trailer. Casual users should not be able to buy one immediately. Tune against actual Map 1 playthroughs after normal expenses, not login streaks alone.
- **Oyster Mill story trailer:** preserve the existing Redban debt-settlement reward and safehouse; grant one usable driveway storage slot without an additional purchase. Backfill eligible existing players once. Never charge the player twice for this reward.
- Keep the existing four free public garage spaces per player. All owned-property slots add to, rather than replace, these four. A player with only the earned trailer has five total slots.
- NPC/story-only homes such as Travis's motorhome and Jake's Blue Stilt are reference listings, not purchasable NPC residences. Keep mission access and story continuity intact.
- The first release should support permanent deeds, visits to the correct existing interiors, and reliable vehicle storage. No resale, mortgages, taxes, rent, furniture purchases, or player-to-player property trading in v1.

**Proposed world model (implementation recommendation, not a separate confirmed decision):** multiple players may independently own the same authored address, each with their own private deed/interior/garage state. One deed per player per address. This avoids permanently selling out all attainable starter homes in a multiplayer world. Do not alter the common exterior or permit access to another owner's garage. A shared address is not shared vehicle storage. If unique plots are later desired, that is a separate design and migration decision.

## 2. Current code and economy baseline

Original audit against dev at `dd40225` (2026-12-22), updated against pulled dev `c87bb66` for the live taxi contract. These were pre-implementation behaviors, not the current housing changes.

| System | Current behavior | Reference |
|---|---|---|
| Vice Homes | 41 model listings, rendered photo thumbnails, search/type/price filters, favorites and detail pages; no buying. The displayed $4,500–$2.25M catalog values are relative model estimates, not server purchase quotes. | `shared/home-listings.js`, `game3d/real-estate-app.js`, `game3d/dockside-phone.js` |
| Game cash | New accounts start at $500. Three live dealer cars cost $400, $1,200, $3,500. An owned car purchase debits cash and reserves a garage slot. Paid/owned upgrades and paint survive garage recovery. | `server/db/accounts-store.js`, `shared/vehicle-ownership.js`, `server/services/vehicle-ownership-service.js`, `server/db/vehicles-store.js` |
| Mission earnings | Mrs. Alvarez’s live repeatable taxi fare: $400 on time; Marta’s $350 fare is first-clear only. Other story rewards are commonly $300–$800, with one-time and debt-settlement conditions. Do not assume all mission rewards repeat. | `data/missions/contracts.json`, `data/missions/story-workshop.json`, `server/services/mission-service.js` |
| HEAT | Each UTC date provides 10 HEAT from login/game connection/wallet access; jobs do not currently award HEAT. Pack sizes: 200/$1.99, 500/$4.99, 1,200/$9.99, 2,800/$19.99 USD. | `server/db/heat.js`, `server/services/heat-payments.js`, [HEAT guide](heat.md) |
| Premium decals/neons/vinyls | 300/500/800 HEAT respectively. Entitlements are permanent account unlocks, not vehicle-specific ownership. Compatibility and owned entitlements are checked on the server when equipping. | `server/services/heat-catalog.js`, `server/http/shop-routes.js`, `server/db/customs.js`, `auto-shop/catalog.js` |
| Garages | Vice Key has exactly one enabled authored garage, `vk-public-garage-1`, public with capacity 4 per owner. As of the audit, 68 placed residential model objects and zero configured home garages; visual doors/bays are not functional storage. | `data/island-maps/vice-key-1.json`, `shared/vehicle-ownership.js`, `game3d/garage-ui.js` |
| Story reward | Pay Redban settles $2,500 debt and remembers the Oyster Mill trailer as a mission safehouse; it does not create a persistent general property deed or garage access. | `server/services/mission-service.js`, `shared/vice-key-locations.js`, `shared/room.js` |
| House interiors | A placed house can have a linked matching interior and a real door; current interior entry checks placement, player distance and elevation, not a general deed permission. | `shared/interiors.js`, `shared/home-interior-plans.js`, `shared/island-layout.js`, `shared/room.js` |

HEAT is not game cash. Current HEAT memory/isolated playtest mode lacks durable purchases. Real deed transactions must use authenticated durable storage, not a local UI flag or offline simulation.

## 3. Economy tuning hypothesis (not final prices)

Use a separate authored transaction-price table keyed by real property/address, rather than converting the current showcase/model estimates directly into chargeable amounts.

| Tier | Starting cash hypothesis | HEAT hypothesis | Storage |
|---|---:|---:|---|
| Earned Oyster Mill trailer | Story debt already settled | 0 | +1 verified driveway slot |
| Purchasable entry trailer | $6,000–$8,000 | 0 | +1 verified driveway slot |
| Small/coastal/suburban home | $12,000–$18,000 for initial affordable models | 0 for accessible options | +1 or +2 verified slots, depending on the property |
| Better suburban / prestige homes | Additional cash, tuned from earnings and location | Select expensive prestige listings can require HEAT | Actual verified bays/parking only |
| Premium mansion / estate | Higher cash requirement, tune by property | Start testing 1,200–2,800 HEAT | Actual verified bays; no imaginary slots |

At the actual $400 repeatable live taxi fare, $6k–$8k is about 15–20 gross fares from zero **before** car purchases, repairs, food, mission income, and existing cash. This is arithmetic, not a measurement of elapsed play or session count. Record net cash earned over real Map 1 sessions, including costs, failed or late jobs, and repeatable vs one-time mission rewards. Compare casual and regular free players; adjust target prices or job earnings rather than blindly multiplying the original catalog prices.

At the current 10 HEAT/day login drip, 1,200–2,800 HEAT means 120–280 claimed days from zero if nothing is spent on other unlocks. Paid packs accelerate this; they must never be a prerequisite. Decide whether later gameplay achievements should also award HEAT only after observing progression. Do not change the HEAT earning rate in this task or quietly inflate car prices to fund housing.

Suggested rollout: one purchasable trailer and one modest home with verified storage, then more addresses and premium homes. Finish the relevant interiors/driveways before enabling each listing. Maintain a clear distinction between unavailable/model-only, for-sale, insufficient funds, story-earned and owned. Do not imply a preview is a purchasable physical address when it isn't.

## 4. Stable address and garage data

Separate the following identities:

1. Model ID: visual recipe, photo and reusable interior; detailed/base aliases and color variations still refer to one model.
2. Property definition ID: stable authored regional address (region + immutable placement ID), listing label, canonical model ID, purchase eligibility, price in each currency, actual interior door, storage anchors and allowed vehicle kinds. Don't derive a persistent ID from a display name or coordinates. New address definitions should be explicit, not automatically make every residential placement saleable.
3. Deed instance: owner and property definition, acquisition source (story or purchase), price components at acquisition, acquisition time, access/state. Unique (owner, definition) for the proposed private-instance model.
4. Vehicle identity and home garage: the existing owned-vehicle UUID, per-address home garage assignment and active/stored state. A vehicle can occupy one reservation only.

Reuse the `owned_properties` schema (`property_definition_id`, `region_id`, `garage_capacity`, owner, state) and audit the partially prepared `owned_vehicles.garage_property_id` column before deciding the final mapping. The live garage code actually uses `player_garages` and `owned_vehicles.garage_id`. Design a single authoritative access check backed by the deed (or a transactional synchronized mapping in `player_garages`), not competing sources of capacity. Prevent the existing standalone garage purchase endpoint from selling a property-only garage independently.

Capacity is not a global pool that allows unlimited vehicles at a small driveway. Each home has a limit and its own storage/retrieval location; sum limits for the account-wide total. Keep the existing public garage and its vehicles untouched. Keep car kinds restricted to the existing supported live road-car loop until other vehicle types have safe spawn systems.

Use actual geometry for capacities and driveway positions. The current ground-floor interior plans report one enclosed bay for Biscayne L-Wing, Coral Split-Level, Suncoast Lanai, Palm Bend and Evergreen; two for Jacaranda, Cypress Screen Court, Kingfisher and Buttonwood. The Ref homes report zero enclosed bays; verify any carport/driveway as an explicit outdoor slot. Reuse `suburbanGarageBays` and `suburbanDrive` in `shared/florida-suburban.js`; transform local anchors correctly for scaled/rotated placements, including angled garages. Audit mansions individually; no blanket premium capacity. Missing or blocked safe approach/spawn prevents enabling the address.

Map Editor should eventually provide authoring for sale eligibility, garage capacity and spawn/door markers, with read-only preview and validation. Protect story locations and the stable IDs of occupied properties across map changes.

## 5. Server transaction design

Build a property-domain service alongside the existing vehicle service rather than adding homes to the generic cosmetic `heatCatalog` as if they were vinyls. The wallet/ledger primitives (`wallet`, `postHeat`) can be reused in the same transaction; the existing `buyHeatItem` opens its own transaction and is not suitable for atomic dual-currency deeds.

Candidate flow (names illustrative):
- Authenticated catalog/status endpoint returns real property IDs, ownership, authoritative cash/HEAT prices, capacity, and availability. Use the existing wallet checkout for a voluntary top-up, not direct card purchases of a deed.
- Confirm each purchase with a server-resolved quote/version plus a validated client idempotency key. Never trust the client's price, model, capacity or owner ID. Reject impersonated sessions, unsupported offline modes and disabled features.
- In one Postgres transaction, serialize the player's purchase with a consistent lock order (review all existing player, wallet and payment locks); recheck price, ownership and both balances. Debit cash via the cash ledger path, debit HEAT via its ledger, create deed and garage access, record acquisition metadata and idempotent response. All commit together or all roll back. Map stable address data is server-authoritative.
- Same request replay returns the same deed without a second debit. Changed payload with reused key is rejected. Concurrent sessions cannot overdraw cash or HEAT, buy duplicate deeds, or double-allocate a home slot.
- Refresh live account balances with existing room synchronization after commit; refresh phone, garage and vehicle-buy destination choices. Reconnect/reload must show committed state even when the first response is lost.
- Story award: extend the durable mission settlement/recovery path so successful Pay Redban leads to exactly one deed/one slot. Safely reconcile historic succeeded mission progress; verify authored `OWNED_TRAILER` ID. Keep the existing safehouse spawn fallback and avoid a paid duplicate listing.

Do not implement an end-run around HEAT by chaining separate browser calls for cash, entitlement, and property acquisition.

**Paid premium refund blocker:** existing Stripe reconciliation deducts only available HEAT, stops at zero, and leaves permanent cosmetic unlocks. Applying that blindly to housing creates potentially unrecovered paid value and a risk of stranded cars if a deed is later revoked. Before premium sales, explicitly decide a refund/dispute policy and test it. Candidate: record outstanding reversals, gate future premium purchases until resolved; never delete a deed/slot or seize a car silently. Any actual removal or suspension requires a defined grace/recovery/relocation flow and support process. Cash-only v1 can be tested separately. Keep paid-property transactions disabled until this is resolved.

## 6. Player experience

- Build on the existing Vice Homes phone tab; actual listings show property address, real cash/HEAT quote, verified garage slots, ownership, and eligibility. Retain all 41 preview models for browsing. Existing patrons can see their properties in a dedicated My Homes view.
- Show what the home adds (e.g. 4 public + 1 story + 2 owned = 7 total) and list available/occupied slots per address. Allow selecting an owned garage at the dealership rather than always defaulting to the public garage. Support moving an owned car between authorized garages when destination has a vacancy; reuse the existing store/retrieve/recall and blocked driveway behavior.
- Walk in via existing game door and matching interior. Server enforces the deed/access rule, but story and public tour paths must not break. Preview/tour is read-only; visitors never receive storage rights or write access. Use private owner-specific storage and visit state, without globally spawning furniture or all parked cars. Later primary-residence selection, guest invitations and partner cohabitation require separate rules.
- Explicit feature switch: catalog continues to work while purchase route and buttons are disabled. Use developer/test environment first; no production activation as a side effect of a dev change.
- Preserve desktop P, touch Phone button, localization (EN/PT/ES), filters and saved listings. Player-facing confirmation clearly lists **both** currency amounts and bays added. No payment or buy control until permitted.

## 7. Implementation sequence and acceptance checks (future)

1. Validate Map 1 eligible addresses, story trailer anchor and real garage markers. Record a price/bay matrix and a repeatable earnings benchmark.
2. Add backward-compatible idempotent data migrations and server domain transactions, including mission award/reconciliation. Use disposable Postgres for testing. Never repeat destructive startup transforms; see `docs/server.md`.
3. Integrate per-home access and capacity with existing vehicle store and car purchase service. Garage recalls, transfers, customization and restart recovery must preserve the same vehicle UUID and setup.
4. Connect catalog/details/My Homes and property garage UI behind a disabled-by-default switch. Add Map Editor validation and map-change migration strategy.
5. Verify the free cash progression before expanding. Review the premium HEAT refund blocker, test signed sandbox payment events, and only then consider opt-in premium rollout.

Required tests:
- Entry homes cash-only and reachable in target sessions; a free user can accumulate HEAT for every premium listing. Catalog prices/availability reflect server definitions, not client input.
- Insufficient cash, insufficient HEAT, stale quote, invalid/duplicate address, reserved NPC home, invalid auth, administrative impersonation, offline state, disabled purchase endpoint. No partial writes or balance changes.
- Concurrent purchases of the same address/by two devices and different users; duplicate request retries; simultaneous car and housing spending; Stripe webhook repeats; failure mid-transaction and server restart.
- New and historic completed story players obtain exactly one Oyster Mill deed and one slot; incomplete story players never inherit it.
- Four public slots unchanged; stacked properties increase total; capacity checked at each garage. Cars cannot occupy two reservations or spawn twice; garage full and destination blocked preserve the vehicle, paint, vinyls, upgrades and home assignment. Reconnect and region switching preserve state; access to another player's collection denied.
- Real Map 1 door, driveway and spawn checks, including angled/raised homes and disconnected clients. Story and shop door regressions. Desktop and mobile UI check; only existing browse behavior when buying disabled.

See also [economy roadmap Phase 4](mmo-economy-and-online-features-plan.md#phase-4--houses-and-player-property), [lifestyle backlog](todo-lifestyle-mechanics.md), [HEAT and Afterhours documentation](heat.md).

## 8. Dev playtest handoff (2026-12-22)

Purchases are **enabled by default on dev servers, including the account-free solo and generated guest story playtests, and admin play-as sessions**. There is no separate housing flag or loopback-only request gate. Start the normal dev server (use a free port if the current server is running):

```sh
bun run dev 5186
```

The current Map 1 deed ladder (server-authored prices; edit eligible address prices from Map Editor, then explicitly Save File):

| Address | Cash | HEAT | Additional car bays |
|---|---:|---:|---:|
| Oyster Mill Trailer (story) | No purchase | 0 | 1 outdoor |
| 18 Juniper Cove Crescent (Gulfstream) | $7,000 | 0 | 1 outdoor |
| 52 Aster Coast Road (Palm Bend) | $12,000 | 0 | 1 |
| 14 Inlet House Lane (Coral Split) | $13,500 | 0 | 1 |
| 84 Aster Coast Road (Biscayne) | $15,000 | 0 | 1 |
| 28 Seagrape Crescent (Suncoast) | $16,500 | 0 | 1 |
| 11 Frangipani Drive (Jacaranda) | $18,000 | 0 | 2 |
| 17 Frangipani Drive (Cypress) | $23,000 | 0 | 2 |
| 23 Frangipani Drive (Kingfisher) | $32,000 | 1,200 | 2 |
| 96 Aster Coast Road (Buttonwood) | $42,000 | 1,800 | 2 |

Both Gulfstream trailer deeds reserve one actual gravel outdoor parking space aligned with the existing spawn; neither implies an enclosed garage. The authored map presently has no mansion placements. They remain model previews instead of fictitious sale addresses. Maximum presently configured storage with all ten deeds is 18 (4 public + 14 property slots); two-bay cash-only homes remain available independent of HEAT. Both editor save routes reject an established property ID being removed, repurposed or blocked. An intentional removal requires an explicit migration preserving every deed and reserved car. See [Economy balance audit](economy-balance-audit.md) for wider price recommendations.

Open `http://localhost:5186/landing.html` in a local browser, sign in to a local development account, and open Phone → Homes → available addresses. Premium playtest spending must be drawn from earned/admin-granted/test-mode HEAT only; it is disabled with live Stripe credentials or a wallet with live/unclassified paid orders or outstanding reversals. Published releases, production processes and non-dev servers remain disabled until separately approved. When testing changes, stop/restart the existing dev process if needed: rerunning the launcher for an already-serving checkout can reuse that process. Check the running commit at /version. Do not use a real Stripe charge for this playtest. Solo and local guest story sessions can buy cash homes using their own session wallet and garage store. Deeds and vehicles remain session-only, exactly like their existing cash and inventory; nothing transfers to an online account. HEAT homes still require HEAT: these isolated sessions have no paid wallet. A regular PostgreSQL-backed account retains purchases across server restarts.

Manual checklist:
1. Play the story through Pay Redban, then verify the Oyster Mill deed and fifth total slot. Existing eligible story players should see the same on reconnect, without paying or receiving duplicate grants.
2. From a regular/free player's point of view, estimate net cash retained in 4–6 substantial sessions. At the $400 live repeatable fare, a $7,000 starter is 17.5 gross fares (18 whole fares from zero). Four completed fares per session yield $1,600 gross; example costs of one $20 meal and a $100 service leave $1,480 before other expenses. Five such sessions net $7,400; this is a scenario, not observed playtime.
3. Buy a cash home, buy a second home and confirm the total capacity grows by each verified driveway/bay count. Select the purchased garage when buying a car, retrieve/drive/store/recall it, then reconnect. A second account should have no access to the first account's garage, even at the same exterior.
4. Try buying a premium home on a test-only wallet; verify the confirmation charges both currencies exactly once and displays the new garage access. Try a duplicate purchase, a full bay, and insufficient funds.
5. Open **Admin → Economy** and compare the actual dealer stickers, model values, cash/HEAT house prices, repeatable earnings, upgrades, meal/date/service sinks and other catalog rows. Use the recommendations as playtest hypotheses, not as already-measured progression. The initial housing pass retained other prices; the subsequent [balance pass](mmo-economy-balance.md) adjusts dealer offers, parts and one entry HEAT decal while keeping mission, ordinary item, paid pack and property prices intact.

Do not activate production purchasing or real-money premium deeds until playtest approval and a deliberate refund/dispute policy. The developer payment/refund gate protects testing; it is not a final production policy. Unplaced mansion models remain previews until real addresses, walkable interiors and safe storage anchors exist.
