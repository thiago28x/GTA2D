# MMO economy balance v1 — Map 1

This is the implemented game-cash balance following the housing playtest work. Keep the economy consistent as new vehicles, property, jobs, shops and expensive prestige items are added. Do not quietly revalue previously owned assets or player balances. This is a tested starting calibration, not a claim that real player inflation has already been measured.

## One common unit of effort

One repeatable successful Alvarez taxi fare pays **$400**, unlocked through the current story. Marta's $350 trial is a first-clear reward, not a repeat faucet. Keep the current $500 account starting cash and existing job rewards, debt/plot missions, everyday meals, dates, services, HEAT packs, earnable HEAT (10 per UTC day), and housing ladder. HEAT is never convertible to game cash. The new economy rules are based on gross fare equivalents, not a claim about hours.

The first starter trailer is $7,000 (~18 full fares from zero) and should be attainable in 4–6 substantive sessions after typical normal expenses, not instantly. A calibration scenario of four completed fares, one meal ($20) and one $100 service per session retains $1,480; five such sessions retain $7,400. If the actual net pace is different, adjust a defined tier after measurement, not all values at once. With $500 starting cash, the $400 Gulf and no other upfront purchases, the example reaches the trailer in five sessions; buying the $3,600 street brakes/ECU/turbo set first stretches that scenario to eight sessions. Six sessions on the latter path require another $270 net per session. These are sensitivity estimates, not measured playtime: story debt, mission unlock timing, failed jobs, pickups and other costs must be observed before repricing.

## Vehicles and collector progression

**Vehicle model appraisal and retail are different, but have one predictable relationship.** Vehicle models retain their authored appraisal values in Cars 3D; actual cash-dealer retail is 10% of that appraisal, rounded to 50 below $1k, 100 up to $100k, and 1,000 above that, with a nonzero minimum of $100. A missing/null/nonpositive appraisal is **not a free offer**. Code: `shared/economy-balance.js`; real dealer offers derive from it. The Cars 3D modal shows the projected retail while editing the appraisal and Admin → Economy shows actual offers separately from model-only/future estimates. Merely adding a model does not make it purchasable. Premium-only models are still excluded from cash sales.

| Progression | Examples (actual or projected) | Equivalent gross $400 fares |
|---|---:|---:|
| Starter | Gulf $400, basic food/maintenance $4–100 | 1 fare for car |
| Early collection | Camero $3,800 | 9.5 |
| First home | $7,000 trailer, +1 bay | 17.5 |
| Tuned/rare road car | Skyline $16,500 | 41.25 |
| Suburban collection | $18k–$23k two-bay homes (cash only) | 45–57.5 |
| Prestige addresses | $32k/$42k + 1,200/1,800 HEAT | 80/105 + HEAT |
| Future collector vehicle | $1M appraisal → $100k retail | 250 |
| Future ultra-luxury vehicle | $3M appraisal → $300k retail | 750 |
| Future ultimate prestige | $10M appraisal → $1M retail | 2,500 |

Do not make every vehicle available on the starter island. Future estates, yachts, rare vehicles and collectors' items should preserve their authored relative prices and actual acquisition/region unlock constraints. High-end things are intentionally long-term goals. Future difficult/long jobs should be priced by duration, risk, and genuinely verified net income (e.g. test $800–$1,600 for advanced contracts), not automatic levels multiplying all payouts. A new high-tier job must not displace all other activities or allow AFK farming. There are no new unearned job rewards in this pass.

## Afterhours customization

Performance and premium visual upgrades must compete fairly with other purchases. Street parts cost 1.5–5 repeat fares and are useful on a starter car; sport/race tiers remain long-term sinks.

| Upgrade | Street | Sport | Race |
|---|---:|---:|---:|
| Brakes | $600 | $2,200 | $7,000 |
| Engine | $1,000 | $3,800 | $12,000 |
| Turbo | $2,000 | $5,000 | $15,000 |
| Gearbox | $1,200 | $3,500 | $9,000 |
| Armor | $1,200 | $3,500 | $8,500 |

A street brakes/ECU/turbo set costs $3,600; the full race set of five is $51,500. Appearance choices are accessible (e.g. $150 plate, $250 tint, $600 rally stripes, $800 neon) while body/finish/show kits still cost more (e.g. $4,500 chrome or $6,000 time-attack kit). Pay 'n Spray offers one-off finishes; Afterhours reusable palette unlocks may reasonably cost slightly more. The Vice Flamingo decal is 200 HEAT (one existing starter pack or 20 claimed days), rather than forcing a top-up beyond the smallest pack. Other decals remain 300, neons 500, vinyls 800, and premium homes retain 1,200/1,800 HEAT. Existing entitlements, parts ownership and banked car builds are untouched. Reinstalling paid parts remains free; no retroactive debt or clawback.

## Cash creation, sinks, and monitoring

- **Sources:** legitimate missions and job attempts, capped street pickups, first-clear collectibles, and milestone level-ups. Money already circulating via gifts or stakes is not income. Direct gifts remain disabled.
- **Sinks:** per-car ownership, upkeep, new performance/cosmetic parts, houses, shops, food, dates, fines and optional prestige. Keep necessary recurring costs small so they don't trap poor players or make routine roleplay unaffordable; aspirational purchases carry the bigger sinks. No new rent/forced taxes.
- **Street cash:** fixed $50–$100 markers, at most $1,200 credited per account per rolling 24 hours and a three-minute per-address cooldown across rooms and servers. The database locks the player row and checks the ledger. Rejoining/restarting/switching islands cannot reset the allowance. Jobs and unique collectibles are not capped by this pickup allowance. No existing balance is reduced.
- **Challenge stakes:** creation and accept reserve both participants before async debits, settlement returns/pays only actually funded stakes. A cancelled, declined or expired unaccepted invite cannot mint a second deposit. Nonzero stakes require level 3 for both participants so brand-new accounts cannot immediately use deliberate challenge losses to transfer their signup allowance; free challenges remain available. This is friction, not a complete anti-alt system. Normal disconnects return/pay actual funded stakes through the ledger. Staked challenges still use live room state; a crash before settlement may leave an unrecovered debit. Do not enable a persistent player marketplace or paid trading until durable escrow, atomic transfer, asset conservation, recovery and anti-alt/fraud protections exist. The aggregate transfer net can expose unmatched money movement.
- **Admin → Economy** displays a seven-day cash circulation snapshot (gameplay cash generated, removed, net, account supply, ledger-active/new accounts, transfer/other net and per-reason totals). It queries the same authoritative cash ledger, filters out zero-cash transactions, separates HEAT/USD from game cash, and shows no player identities. Initial signup balances and non-ledger historical adjustments are not included in the flow totals; new accounts and current supply are shown separately. Aggregate unknown/admin reasons remain separate, not misclassified as job earnings.

The dashboard flags sink coverage below 50% after at least 10 ledger-active accounts and $20,000 of gameplay source volume; this is a review warning, not proof of inflation. Review the cash source/sink ratio and gross/actual net earnings periodically as real players arrive. Rising currency supply can be normal when population grows; assess per-active-player income and demand, not supply alone. Persistent unrestricted transfers, duplicable rewards, retry/reconnect abuse and account farming must not create value. Increase long-term desirable sinks and content variety before imposing universal taxes or indiscriminate price inflation. Preserve currency separation and never sell an exclusive utility advantage only for real money.

## Add something new

1. Assign its acquisition tier, eligibility, cash/HEAT currency, and expected effort relative to the current repeatable job. Enter vehicle **appraisal** in the Cars 3D editor, add a real dealer offer only when its acquisition and storage are supported. Use validated Map Editor property prices for actual houses; preview appraisals are not checkout prices.
2. Ordinary consumables should normally cost a small fraction of one successful job ($4–40); frequent repairs should be affordable; midgame durable upgrades and homes many fares; aspirational collectibles hundreds of fares. Prefer a distinct purpose at each price tier, not just arbitrary price tags.
3. The server quote must derive from the same shared data as the UI (no client price trust). Test insufficiency, simultaneous spend, idempotency, reconnect, unsuccessful rewards, inventory and storage. New earn/spend ledger reasons must be classified in `server/services/economy-flow.js`. Review Admin → Economy after adding the feature.
4. No automatic production rollout. Dev balance changes require playtesting; live HEAT-funded deeds remain disabled pending production refund/dispute and garage-recovery policy.

See [housing ownership plan](housing-ownership-plan.md), [initial economy audit](economy-balance-audit.md), and [economy roadmap](mmo-economy-and-online-features-plan.md).

## Public showroom

`showroom.html` is accessible from the landing page, lobby and in-game phone. It has no login wall for browsing. The public read-only `GET /api/shop/showroom` projects the active Vice Key property placements, actual dealer stock, HEAT cosmetics and pack prices from their existing authoritative sources; it neither reads a player's account nor creates a payment. The public purchase UI shows only actionable offers (or previously purchased cars for delivery/recovery); unpriced estate reference models and unfinished partner outfits remain outside the storefront. Homes are shown only when the address is actually available for purchase. Internal model galleries and historical reference arrays remain separate from checkout.

The wallet and login reward use the existing authenticated `/api/shop/wallet`; the pack purchase calls the existing `/api/shop/checkout` only after the player confirms the exact pack and account. Checkout still requires a supported, configured Stripe provider and the existing receipt/webhook verification. A failed or ambiguous request reuses the same idempotency key. Never hardcode pack prices or add a separate fulfillment path. The phone showroom opens in a separate tab without closing the game.

For the six permanent HEAT-only stock-car offers, update authoritative SKU, price and paint in `shared/seasonal-car-offers.js`; the public catalog derives its featured assortment from those offers. Stock cash dealership prices stay separate. Admin → Economy shows an all-time HEAT car sales table with distinct permanent/Christmas rows, no double-counting pack revenue. For visual merchandising, regenerate game-model WebPs with `bun scripts/render-showroom-art.mjs` (Chrome required). House exteriors use `assets/real-estate` from the existing home-listing renderer; interiors use the actual reusable ground-floor plans. Model previews are lazy-loaded and disposable, with no permanent WebGL context on the catalog page.
